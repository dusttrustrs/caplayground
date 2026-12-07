import React, { useEffect, useRef } from "react";
import { CAEmitterLayer, CAEmitterCell } from "./emitter";
import { EmitterLayer } from "@/lib/ca/types";
import { useTimeline } from "@/context/TimelineContext";
import { useViewer, useViewerEmitterCellImages } from "../ViewerContext";

export function EmitterCanvas({
  layer: emitterLayer,
  useYUp,
}: {
  layer: EmitterLayer;
  useYUp: boolean;
}) {
  const { width: docWidth, height: docHeight } = useViewer();
  const { isPlaying } = useTimeline();
  const paused = !isPlaying;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafIdRef = useRef<number>(0);
  const runningRef = useRef(!paused);
  const layerRef = useRef<CAEmitterLayer>(null);
  const startAnimationRef = useRef<(() => void) | null>(null);

  const cellImages = useViewerEmitterCellImages(
    emitterLayer.emitterCells || []
  );

  useEffect(() => {
    runningRef.current = !paused;
    const onVis = () => {
      if (document.visibilityState !== "visible") {
        runningRef.current = false;
      } else {
        runningRef.current = !paused;
        if (!paused && layerRef.current && startAnimationRef.current) {
          startAnimationRef.current();
        }
      }
    };
    document.addEventListener("visibilitychange", onVis);

    if (!paused && layerRef.current && startAnimationRef.current) {
      startAnimationRef.current();
    }

    return () => {
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [paused]);

  const emitterSerialized = JSON.stringify({
    cells: emitterLayer.emitterCells,
    pos: emitterLayer.emitterPosition,
    size: emitterLayer.emitterSize,
  });

  useEffect(() => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const geometryFlipped = !useYUp;
    if (geometryFlipped) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      ctx.setTransform(1, 0, 0, -1, 0, canvas.height);
    }
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.translate(0, geometryFlipped ? -emitterLayer.size.h : 0);

    const layer = new CAEmitterLayer();
    layer.emitterPosition = emitterLayer.emitterPosition;
    layer.emitterSize = emitterLayer.emitterSize;
    layer.emitterShape = emitterLayer.emitterShape || layer.emitterShape;
    layer.emitterMode = emitterLayer.emitterMode || layer.emitterMode;
    layer.geometryFlipped = geometryFlipped;
    layer.speed = emitterLayer.speed ?? 1;
    layer.renderMode = emitterLayer.renderMode || layer.renderMode;
    layerRef.current = layer;

    const loadedCells = (emitterLayer.emitterCells || []).map((cell) => {
      const img = cellImages.get(cell.id) || null;
      const newCell = new CAEmitterCell();
      newCell.name = cell.id;
      newCell.contents = img;
      newCell.contentsScale = cell.contentsScale;
      newCell.birthRate = cell.birthRate;
      newCell.lifetime = cell.lifetime;
      newCell.velocity = cell.velocity;
      newCell.emissionRange = (Math.PI * cell.emissionRange) / 180;
      newCell.emissionLongitude = (Math.PI * cell.emissionLongitude) / 180;
      newCell.emissionLatitude = (Math.PI * cell.emissionLatitude) / 180;
      newCell.scale = cell.scale;
      const hex = (cell.color || "#FFFFFF").replace("#", "");
      newCell.red = parseInt(hex.slice(0, 2), 16) / 255;
      newCell.green = parseInt(hex.slice(2, 4), 16) / 255;
      newCell.blue = parseInt(hex.slice(4, 6), 16) / 255;
      newCell.redRange = cell.redRange;
      newCell.greenRange = cell.greenRange;
      newCell.blueRange = cell.blueRange;
      newCell.redSpeed = cell.redSpeed;
      newCell.greenSpeed = cell.greenSpeed;
      newCell.blueSpeed = cell.blueSpeed;
      newCell.scaleRange = cell.scaleRange;
      newCell.scaleSpeed = cell.scaleSpeed;
      newCell.alpha = cell.alpha;
      newCell.alphaRange = cell.alphaRange;
      newCell.alphaSpeed = cell.alphaSpeed;
      newCell.spin = (Math.PI * cell.spin) / 180;
      newCell.spinRange = (Math.PI * cell.spinRange) / 180;
      newCell.yAcceleration = cell.yAcceleration || 0;
      newCell.xAcceleration = cell.xAcceleration || 0;
      return newCell;
    });

    layer.emitterCells.push(...loadedCells);

    const startAnimation = () => {
      cancelAnimationFrame(rafIdRef.current);

      let last = performance.now();

      const tick = (now: number) => {
        if (!runningRef.current) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
        const speed = layerRef.current?.speed ?? 1;
        layerRef.current?.step(dt * speed);
        layerRef.current?.draw(ctx);

        rafIdRef.current = requestAnimationFrame(tick);
      };

      rafIdRef.current = requestAnimationFrame(tick);
    };

    startAnimationRef.current = startAnimation;
    if (runningRef.current) {
      startAnimation();
    }

    return () => {
      cancelAnimationFrame(rafIdRef.current);
    };
  }, [
    emitterSerialized,
    useYUp,
    emitterLayer.size.h,
    emitterLayer.emitterShape,
    emitterLayer.emitterMode,
    emitterLayer.renderMode,
    emitterLayer.speed,
    cellImages,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={docWidth * 4}
      height={docHeight * 4}
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        width: docWidth * 4,
        height: docHeight * 4,
        pointerEvents: "none",
        background: "transparent",
        transform: "translateX(-50%) translateY(50%)",
      }}
    />
  );
}
