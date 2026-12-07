"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnyLayer, GyroParallaxDictionary } from "@/lib/ca/types";
import { lerp, lerpColor } from "@/lib/viewer/layer-math";
import type { CAEmitterCell } from "./emitter/emitter";

export interface ViewerContextValue {
  width: number;
  height: number;
  activeState: string;
  parallaxGroups: GyroParallaxDictionary[];
  resolveAssetUrl: (srcOrName?: string) => string | null;
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export function useViewer(): ViewerContextValue {
  const ctx = useContext(ViewerContext);
  if (!ctx) {
    throw new Error("useViewer must be used inside <ViewerProvider>");
  }
  return ctx;
}

const tintedSpriteCache = new Map<string, HTMLCanvasElement>();

export function clearTintedSpriteCache() {
  tintedSpriteCache.clear();
}

export function getTintedSprite(
  img: HTMLImageElement,
  tint: { r: number; g: number; b: number }
): HTMLImageElement | HTMLCanvasElement {
  if (tint.r === 1 && tint.g === 1 && tint.b === 1) return img;
  const qr = Math.round(tint.r * 20) / 20;
  const qg = Math.round(tint.g * 20) / 20;
  const qb = Math.round(tint.b * 20) / 20;
  const key = `${img.src}|${qr},${qg},${qb}`;

  const existing = tintedSpriteCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width || 1;
  canvas.height = img.naturalHeight || img.height || 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);

  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = `rgb(${Math.floor(qr * 255)},${Math.floor(qg * 255)},${Math.floor(qb * 255)})`;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(img, 0, 0);

  tintedSpriteCache.set(key, canvas);
  return canvas;
}

function lookupAsset(map: Map<string, string>, raw?: string): string | null {
  if (!raw) return null;
  if (/^(blob:|data:)/i.test(raw)) return raw;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const direct = map.get(trimmed);
  if (direct) return direct;

  const basename = trimmed.split("/").pop() || trimmed;
  const candidates = [basename, basename.toLowerCase()];
  try {
    const decoded = decodeURIComponent(basename);
    candidates.push(decoded, decoded.toLowerCase());
  } catch {
    // ignore malformed URI sequences
  }

  for (const key of candidates) {
    const hit = map.get(key);
    if (hit) return hit;
  }
  return null;
}

export function ViewerProvider({
  width,
  height,
  activeState,
  parallaxGroups,
  assetUrls,
  fallbackAssetUrls,
  children,
}: {
  width: number;
  height: number;
  activeState: string;
  parallaxGroups: GyroParallaxDictionary[];
  assetUrls: Map<string, string>;
  fallbackAssetUrls?: Map<string, string>;
  children: React.ReactNode;
}) {
  const resolveAssetUrl = useCallback(
    (srcOrName?: string): string | null => {
      return (
        lookupAsset(assetUrls, srcOrName) ??
        (fallbackAssetUrls ? lookupAsset(fallbackAssetUrls, srcOrName) : null)
      );
    },
    [assetUrls, fallbackAssetUrls]
  );

  const value = useMemo<ViewerContextValue>(
    () => ({
      width,
      height,
      activeState,
      parallaxGroups,
      resolveAssetUrl,
    }),
    [width, height, activeState, parallaxGroups, resolveAssetUrl]
  );

  return (
    <ViewerContext.Provider value={value}>{children}</ViewerContext.Provider>
  );
}

export function useViewerAssetUrl(assetSrc?: string): string | null {
  const { resolveAssetUrl } = useViewer();
  return useMemo(() => resolveAssetUrl(assetSrc), [resolveAssetUrl, assetSrc]);
}

export function useViewerVideoFrames(
  frameCount: number,
  framePrefix: string,
  frameExtension: string
): Map<number, string> {
  const { resolveAssetUrl } = useViewer();
  return useMemo(() => {
    const frames = new Map<number, string>();
    for (let i = 0; i < frameCount; i++) {
      const name = `${framePrefix}${i}${frameExtension}`;
      const url = resolveAssetUrl(name);
      if (url) frames.set(i, url);
    }
    return frames;
  }, [resolveAssetUrl, frameCount, framePrefix, frameExtension]);
}

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export function useViewerEmitterCellImages(
  cells: CAEmitterCell[]
): Map<string, HTMLImageElement> {
  const { resolveAssetUrl } = useViewer();
  const [cellImages, setCellImages] = useState<Map<string, HTMLImageElement>>(
    () => new Map()
  );

  const cellKey = useMemo(
    () => JSON.stringify(cells.map((c) => ({ id: c.id, src: c.src }))),
    [cells]
  );

  useEffect(() => {
    if (cells.length === 0) {
      setCellImages(new Map());
      return;
    }

    let cancelled = false;
    (async () => {
      const loaded = new Map<string, HTMLImageElement>();
      for (const cell of cells) {
        if (cancelled) return;
        const url = resolveAssetUrl(cell.src);
        if (!url) continue;
        try {
          const img = await loadImage(url);
          if (!cancelled) {
            loaded.set(cell.id, img);
          }
        } catch (err) {
          console.error(`Failed to load cell image ${cell.id}:`, err);
        }
      }
      if (!cancelled) {
        setCellImages(loaded);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cellKey, resolveAssetUrl, cells]);

  return cellImages;
}

interface TransitionValue {
  position: { x: number; y: number };
  zPosition: number;
  scale: number;
  rotation: number;
  rotationX: number;
  rotationY: number;
  cornerRadius: number;
  opacity: number;
  size: { w: number; h: number };
  backgroundColor?: string;
}

const TRANSITION_DURATION = 800;

export function useViewerStateTransition(layer: AnyLayer): TransitionValue {
  const { activeState } = useViewer();

  const layerX = layer.position.x;
  const layerY = layer.position.y;
  const layerW = layer.size.w;
  const layerH = layer.size.h;
  const layerZ = layer.zPosition ?? 0;
  const layerScale = layer.scale ?? 1;
  const layerRotation = layer.rotation ?? 0;
  const layerRotationX = layer.rotationX ?? 0;
  const layerRotationY = layer.rotationY ?? 0;
  const layerCornerRadius = layer.cornerRadius ?? 0;
  const layerOpacity = layer.opacity ?? 1;
  const layerBgColor = layer.backgroundColor ?? "";

  const [value, setValue] = useState<TransitionValue>(() => ({
    position: { x: layerX, y: layerY },
    zPosition: layerZ,
    scale: layerScale,
    rotation: layerRotation,
    rotationX: layerRotationX,
    rotationY: layerRotationY,
    cornerRadius: layerCornerRadius,
    opacity: layerOpacity,
    size: { w: layerW, h: layerH },
    backgroundColor: layerBgColor,
  }));

  const isTransitioningRef = useRef(false);
  const startValueRef = useRef<TransitionValue>(value);
  const startTimeRef = useRef<number>(0);
  const animationRef = useRef<number | null>(null);
  const previousStateRef = useRef(activeState);

  const target = useMemo<TransitionValue>(
    () => ({
      position: { x: layerX, y: layerY },
      zPosition: layerZ,
      scale: layerScale,
      rotation: layerRotation,
      rotationX: layerRotationX,
      rotationY: layerRotationY,
      cornerRadius: layerCornerRadius,
      opacity: layerOpacity,
      size: { w: layerW, h: layerH },
      backgroundColor: layerBgColor,
    }),
    [
      layerX,
      layerY,
      layerZ,
      layerScale,
      layerRotation,
      layerRotationX,
      layerRotationY,
      layerCornerRadius,
      layerOpacity,
      layerW,
      layerH,
      layerBgColor,
    ]
  );

  useEffect(() => {
    if (activeState !== previousStateRef.current) {
      previousStateRef.current = activeState;
      isTransitioningRef.current = true;
      startValueRef.current = value;
      startTimeRef.current = performance.now();

      const animate = (now: number) => {
        const elapsed = now - startTimeRef.current;
        const progress = Math.min(elapsed / TRANSITION_DURATION, 1);
        const start = startValueRef.current;

        const startBg = start.backgroundColor;
        const targetBg = target.backgroundColor;
        let interpolatedBg = targetBg;
        if (startBg && targetBg && startBg !== targetBg) {
          interpolatedBg = lerpColor(startBg, targetBg, progress);
        }

        setValue({
          position: {
            x: lerp(start.position.x, target.position.x, progress),
            y: lerp(start.position.y, target.position.y, progress),
          },
          zPosition: lerp(start.zPosition, target.zPosition, progress),
          scale: lerp(start.scale, target.scale, progress),
          rotation: lerp(start.rotation, target.rotation, progress),
          rotationX: lerp(start.rotationX, target.rotationX, progress),
          rotationY: lerp(start.rotationY, target.rotationY, progress),
          cornerRadius: lerp(start.cornerRadius, target.cornerRadius, progress),
          opacity: lerp(start.opacity, target.opacity, progress),
          size: {
            w: lerp(start.size.w, target.size.w, progress),
            h: lerp(start.size.h, target.size.h, progress),
          },
          backgroundColor: interpolatedBg,
        });

        if (progress < 1) {
          animationRef.current = requestAnimationFrame(animate);
        } else {
          isTransitioningRef.current = false;
          animationRef.current = null;
        }
      };

      animationRef.current = requestAnimationFrame(animate);
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [activeState, target]);

  useEffect(() => {
    if (!isTransitioningRef.current) {
      setValue(target);
    }
  }, [target]);

  return value;
}
