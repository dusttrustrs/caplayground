"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileArchive,
  FolderOpen,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Rotate3D,
} from "lucide-react";
import { TimelineProvider, useTimeline } from "@/context/TimelineContext";
import { TendiesStage } from "@/components/viewer/TendiesStage";
import {
  isTauri,
  openTendiesFileDialog,
  readTendiesFromPath,
} from "@/lib/tauri";
import {
  parseTendiesFile,
  type ParsedTendiesScene,
} from "@/lib/viewer/tendies-parser";

function extractFileName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/");
  return normalized.split("/").pop() || filePath;
}

function ViewerWorkspace() {
  const { isPlaying, play, pause, resetAndPlay } = useTimeline();
  const [scene, setScene] = useState<ParsedTendiesScene | null>(null);
  const [activeState, setActiveState] = useState<string>("Base State");
  const [fitMode, setFitMode] = useState<"contain" | "cover">("contain");
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useGyroControls, setUseGyroControls] = useState(false);
  const [gyro, setGyro] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hudVisible, setHudVisible] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudHoverRef = useRef(false);
  const sceneRef = useRef<ParsedTendiesScene | null>(null);

  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);

  useEffect(() => {
    return () => {
      sceneRef.current?.dispose();
    };
  }, []);

  const scheduleHudHide = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    setHudVisible(true);
    hideTimerRef.current = setTimeout(() => {
      if (!hudHoverRef.current) {
        setHudVisible(false);
      }
    }, 2500);
  }, []);

  useEffect(() => {
    if (!scene) {
      setHudVisible(true);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      return;
    }
    scheduleHudHide();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [scene, scheduleHudHide]);

  const loadBytes = useCallback(
    async (data: ArrayBuffer | Uint8Array | Blob, fileName: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const nextScene = await parseTendiesFile(data, fileName);
        setScene((prev) => {
          prev?.dispose();
          return nextScene;
        });
        setActiveState("Base State");
        setUseGyroControls(nextScene.isGyro);
        setGyro({ x: 0, y: 0 });
        resetAndPlay();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "无法解析该 .tendies 文件";
        setError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [resetAndPlay]
  );

  const loadFromPath = useCallback(
    async (filePath: string) => {
      try {
        setIsLoading(true);
        setError(null);
        const bytes = await readTendiesFromPath(filePath);
        await loadBytes(bytes, extractFileName(filePath));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : String(err || "读取文件失败");
        setError(message);
        setIsLoading(false);
      }
    },
    [loadBytes]
  );

  // Tauri v2 native OS File Drop listener
  useEffect(() => {
    if (!isTauri()) return;
    let active = true;
    let unlisten: (() => void) | undefined;

    (async () => {
      const { getCurrentWebview } = await import("@tauri-apps/api/webview");
      const stop = await getCurrentWebview().onDragDropEvent((event) => {
        if (!active) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDragging(true);
        } else if (payload.type === "leave") {
          setIsDragging(false);
        } else if (payload.type === "drop") {
          setIsDragging(false);
          const droppedPath =
            payload.paths.find((p) => /\.(tendies|zip|ca)$/i.test(p)) ??
            payload.paths[0];
          if (droppedPath) {
            void loadFromPath(droppedPath);
          }
        }
      });
      if (!active) {
        stop();
      } else {
        unlisten = stop;
      }
    })();

    return () => {
      active = false;
      unlisten?.();
    };
  }, [loadFromPath]);

  const handleOpenClick = async () => {
    if (isTauri()) {
      const selected = await openTendiesFileDialog();
      if (selected) {
        await loadFromPath(selected);
      }
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await loadBytes(file, file.name);
  };

  const handleWebDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isTauri()) return;
    e.preventDefault();
    setIsDragging(true);
  };

  const handleWebDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (isTauri()) return;
    e.preventDefault();
    setIsDragging(false);
  };

  const handleWebDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    if (isTauri()) return;
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await loadBytes(file, file.name);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scene) {
      scheduleHudHide();
    }
    if (scene && useGyroControls) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        setGyro({
          x: Math.max(-1, Math.min(1, nx)),
          y: Math.max(-1, Math.min(1, ny)),
        });
      }
    }
  };

  const handlePointerLeave = () => {
    if (useGyroControls) {
      setGyro({ x: 0, y: 0 });
    }
  };

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-black text-white select-none"
      onDragOver={handleWebDragOver}
      onDragLeave={handleWebDragLeave}
      onDrop={handleWebDrop}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".tendies,.zip,.ca"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {scene ? (
        <div className="absolute inset-0">
          <TendiesStage
            scene={scene}
            activeState={activeState}
            fitMode={fitMode}
            gyroX={gyro.x}
            gyroY={gyro.y}
            useGyroControls={useGyroControls}
          />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div
            className={`w-full max-w-sm rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
              isDragging
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-white/20 bg-white/[0.03]"
            }`}
          >
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
              <FileArchive className="h-6 w-6 text-white/80" />
            </div>
            <h1 className="text-base font-medium tracking-tight text-white">
              TendiesViewer
            </h1>
            <p className="mt-2 text-xs text-white/60 leading-relaxed">
              将 <code className="text-white/85">.tendies</code> 动态壁纸文件拖入窗口即可全屏预览
            </p>
            <button
              type="button"
              onClick={handleOpenClick}
              disabled={isLoading}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-medium text-black transition hover:bg-white/90 disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {isLoading ? "正在解析..." : "打开 .tendies 文件"}
            </button>
            {error && (
              <p className="mt-4 rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-300 break-words">
                {error}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Drag-over highlight when replacing an already playing wallpaper */}
      {scene && isDragging && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-emerald-400 bg-black/70 px-6 py-4 text-sm font-medium text-emerald-200">
            松开以切换预览新的 .tendies 壁纸
          </div>
        </div>
      )}

      {/* Floating inline error toast when scene is already playing */}
      {scene && error && (
        <div className="absolute top-4 left-1/2 z-50 -translate-x-1/2 max-w-[90vw] rounded-lg border border-red-400/30 bg-red-950/90 px-3 py-1.5 text-xs text-red-200 shadow-lg">
          {error}
        </div>
      )}

      {/* Auto-hiding minimal floating HUD */}
      {scene && (
        <div
          onPointerEnter={() => {
            hudHoverRef.current = true;
            setHudVisible(true);
            if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          }}
          onPointerLeave={() => {
            hudHoverRef.current = false;
            scheduleHudHide();
          }}
          className={`absolute bottom-4 left-1/2 z-30 -translate-x-1/2 flex flex-wrap items-center justify-center gap-1.5 max-w-[94vw] rounded-full border border-white/15 bg-black/70 px-3 py-1.5 backdrop-blur-md shadow-xl transition-opacity duration-300 ${
            hudVisible ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <span
            title={scene.fileName}
            className="max-w-[110px] truncate text-[11px] font-medium text-white/75 px-1"
          >
            {scene.fileName}
          </span>

          <div className="h-3.5 w-px bg-white/15" />

          <button
            type="button"
            title={isPlaying ? "暂停" : "播放"}
            onClick={() => (isPlaying ? pause() : play())}
            className="rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>

          {scene.availableStates.length > 1 && (
            <>
              <div className="h-3.5 w-px bg-white/15" />
              <div className="flex items-center gap-1">
                {scene.availableStates.map((st) => {
                  const active = st === activeState;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setActiveState(st)}
                      className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                        active
                          ? "bg-white text-black font-medium"
                          : "text-white/70 hover:bg-white/15 hover:text-white"
                      }`}
                    >
                      {st === "Base State" ? "Base" : st}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <div className="h-3.5 w-px bg-white/15" />

          <button
            type="button"
            title={fitMode === "contain" ? "切换为铺满裁剪" : "切换为完整适应"}
            onClick={() =>
              setFitMode((m) => (m === "contain" ? "cover" : "contain"))
            }
            className="rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition"
          >
            {fitMode === "contain" ? (
              <Maximize2 className="h-3.5 w-3.5" />
            ) : (
              <Minimize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {scene.isGyro && (
            <button
              type="button"
              title="鼠标陀螺仪视差"
              onClick={() => setUseGyroControls((v) => !v)}
              className={`rounded-full p-1.5 transition ${
                useGyroControls
                  ? "bg-white text-black"
                  : "text-white/80 hover:bg-white/15 hover:text-white"
              }`}
            >
              <Rotate3D className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            title="打开其他 .tendies 文件"
            onClick={handleOpenClick}
            className="rounded-full p-1.5 text-white/80 hover:bg-white/15 hover:text-white transition"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </main>
  );
}

export default function TendiesViewerPage() {
  return (
    <TimelineProvider autoPlay>
      <ViewerWorkspace />
    </TimelineProvider>
  );
}
