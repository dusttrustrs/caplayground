"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides } from "@/lib/viewer/layer-math";
import { ParsedTendiesScene } from "@/lib/viewer/tendies-parser";
import { LayerRenderer } from "./LayerRenderer";
import { ViewerProvider } from "./ViewerContext";

interface TendiesStageProps {
  scene: ParsedTendiesScene;
  activeState: string;
  fitMode: "contain" | "cover";
  gyroX: number;
  gyroY: number;
  useGyroControls: boolean;
}

export function TendiesStage({
  scene,
  activeState,
  fitMode,
  gyroX,
  gyroY,
  useGyroControls,
}: TendiesStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: 460,
    h: 880,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ w: rect.width, h: rect.height });
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = useMemo(() => {
    const sw = Math.max(1, scene.width);
    const sh = Math.max(1, scene.height);
    const rx = viewport.w / sw;
    const ry = viewport.h / sh;
    return fitMode === "cover" ? Math.max(rx, ry) : Math.min(rx, ry);
  }, [viewport.w, viewport.h, scene.width, scene.height, fitMode]);

  const useYUp = scene.geometryFlipped === 0;

  const wallpaperLayers = useMemo(() => {
    if (!scene.wallpaper) return [];
    const overridden = applyOverrides(
      scene.wallpaper.layers,
      scene.wallpaper.stateOverrides,
      activeState
    );
    const rootNamed = overridden.filter(
      (l) => l.name === "FLOATING" || l.name === "BACKGROUND"
    );
    return rootNamed.length > 0 ? rootNamed : overridden;
  }, [scene.wallpaper, activeState]);

  const backgroundLayers = useMemo(() => {
    if (!scene.background) return [];
    return applyOverrides(
      scene.background.layers,
      scene.background.stateOverrides,
      activeState
    );
  }, [scene.background, activeState]);

  const floatingLayers = useMemo(() => {
    if (!scene.floating) return [];
    return applyOverrides(
      scene.floating.layers,
      scene.floating.stateOverrides,
      activeState
    );
  }, [scene.floating, activeState]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden flex items-center justify-center bg-black"
    >
      <div
        style={{
          position: "relative",
          width: scene.width,
          height: scene.height,
          transform: `scale(${scale})`,
          transformOrigin: "center center",
          overflow: "hidden",
          backgroundColor: scene.backgroundColor,
          flexShrink: 0,
        }}
      >
        {scene.wallpaper ? (
          <ViewerProvider
            width={scene.width}
            height={scene.height}
            activeState={activeState}
            parallaxGroups={scene.wallpaper.parallaxGroups}
            assetUrls={scene.wallpaper.assetUrls}
            fallbackAssetUrls={scene.mergedAssetUrls}
          >
            <div style={{ position: "absolute", inset: 0, zIndex: 0 }}>
              {wallpaperLayers.map((layer) => (
                <LayerRenderer
                  key={layer.id}
                  layer={layer}
                  useYUp={useYUp}
                  gyroX={gyroX}
                  gyroY={gyroY}
                  useGyroControls={useGyroControls}
                />
              ))}
            </div>
          </ViewerProvider>
        ) : (
          <>
            {scene.background && (
              <ViewerProvider
                width={scene.width}
                height={scene.height}
                activeState={activeState}
                parallaxGroups={scene.background.parallaxGroups}
                assetUrls={scene.background.assetUrls}
                fallbackAssetUrls={scene.mergedAssetUrls}
              >
                <div style={{ position: "absolute", inset: 0, zIndex: 0 }}>
                  {backgroundLayers.map((layer) => (
                    <LayerRenderer
                      key={layer.id}
                      layer={layer}
                      useYUp={useYUp}
                      gyroX={gyroX}
                      gyroY={gyroY}
                      useGyroControls={useGyroControls}
                    />
                  ))}
                </div>
              </ViewerProvider>
            )}
            {scene.floating && (
              <ViewerProvider
                width={scene.width}
                height={scene.height}
                activeState={activeState}
                parallaxGroups={scene.floating.parallaxGroups}
                assetUrls={scene.floating.assetUrls}
                fallbackAssetUrls={scene.mergedAssetUrls}
              >
                <div style={{ position: "absolute", inset: 0, zIndex: 100 }}>
                  {floatingLayers.map((layer) => (
                    <LayerRenderer
                      key={layer.id}
                      layer={layer}
                      useYUp={useYUp}
                      gyroX={gyroX}
                      gyroY={gyroY}
                      useGyroControls={useGyroControls}
                    />
                  ))}
                </div>
              </ViewerProvider>
            )}
          </>
        )}
      </div>
    </div>
  );
}
