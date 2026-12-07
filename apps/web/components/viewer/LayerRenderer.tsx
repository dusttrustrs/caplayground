import React from "react";
import { AnyLayer, ShapeLayer, TransformLayer } from "@/lib/ca/types";
import { blendModes } from "@/lib/blending";
import { getAnchor } from "@/lib/viewer/layer-math";
import useLayerAnimations from "@/hooks/use-layer-animations";
import { useViewerStateTransition } from "./ViewerContext";
import { EmitterCanvas } from "./emitter/EmitterCanvas";
import GradientRenderer from "./GradientRenderer";
import ImageRenderer from "./ImageRenderer";
import LiquidGlassRenderer from "./LiquidGlassRenderer";
import ReplicatorRenderer from "./ReplicatorRenderer";
import TextRenderer from "./TextRenderer";
import { useTransform } from "./TransformRenderer";
import VideoRenderer from "./VideoRenderer";

interface LayerRendererProps {
  layer: AnyLayer;
  useYUp: boolean;
  gyroX: number;
  gyroY: number;
  useGyroControls: boolean;
  delayMs?: number;
}

const hexToRgba = (hex?: string, alpha?: number): string | undefined => {
  if (!hex) return undefined;
  const m = hex.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return hex;
  const h = m[1].length === 6 ? m[1] : m[1].slice(0, 6);
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = typeof alpha === "number" ? Math.max(0, Math.min(1, alpha)) : 1;
  if (a >= 1) return `rgb(${r}, ${g}, ${b})`;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

const bgStyleFor = (layer: AnyLayer): React.CSSProperties => {
  const hex = layer.backgroundColor as string | undefined;
  const a = layer.backgroundOpacity as number | undefined;
  const css = hexToRgba(hex, a);
  return css ? { background: css } : {};
};

export function LayerRenderer({
  layer: initialLayer,
  useYUp,
  gyroX,
  gyroY,
  useGyroControls,
  delayMs,
}: LayerRendererProps) {
  const layerTransition = useViewerStateTransition(initialLayer);
  const layer = {
    ...initialLayer,
    ...layerTransition,
  };

  const {
    transformString,
    transformedX,
    transformedY,
    transformedAnchorX,
    transformedAnchorY,
  } = useTransform({
    layer: layer as TransformLayer,
    useGyroControls,
    gyroX,
    gyroY,
  });

  const animationOverrides = useLayerAnimations(layer.animations, delayMs);

  const x = transformedX ?? animationOverrides["position.x"] ?? layer.position.x;
  const y = transformedY ?? animationOverrides["position.y"] ?? layer.position.y;
  const z = animationOverrides["zPosition"] ?? layer.zPosition;
  const rotation =
    animationOverrides["transform.rotation.z"] ?? layer.rotation;
  const rotationX =
    animationOverrides["transform.rotation.x"] ?? layer.rotationX;
  const rotationY =
    animationOverrides["transform.rotation.y"] ?? layer.rotationY;
  const width = animationOverrides["bounds.size.width"] ?? layer.size.w;
  const height = animationOverrides["bounds.size.height"] ?? layer.size.h;
  const opacity = animationOverrides["opacity"] ?? layer.opacity;
  const backgroundColor =
    animationOverrides["backgroundColor"] ?? layer.backgroundColor;
  const scale = layer.scale;

  const baseAnchor = getAnchor(layer);
  const anchor = {
    x: transformedAnchorX ?? baseAnchor.x,
    y: transformedAnchorY ?? baseAnchor.y,
  };
  const transformOriginY = useYUp ? (1 - anchor.y) * 100 : anchor.y * 100;

  const nextUseYUp =
    typeof layer.geometryFlipped === "number" && layer.geometryFlipped === 1
      ? !useYUp
      : useYUp;

  const renderChildren = (parent: AnyLayer, childUseYUp: boolean) =>
    parent.children?.map((c) => (
      <LayerRenderer
        key={c.id}
        layer={c}
        useYUp={childUseYUp}
        gyroX={gyroX}
        gyroY={gyroY}
        useGyroControls={useGyroControls}
        delayMs={delayMs}
      />
    ));

  const borderStyle: React.CSSProperties =
    typeof layer.borderWidth === "number" && layer.borderWidth > 0
      ? {
          border: `${layer.borderWidth}px solid ${layer.borderColor || "#000000"}`,
        }
      : {};

  const translateX = x - anchor.x * width;
  const translateY = useYUp
    ? -y - (1 - anchor.y) * height
    : y - anchor.y * height;
  const translateZ = z ?? 0;

  const transforms = [
    `translateX(${translateX}px)`,
    `translateY(${translateY}px)`,
    `translateZ(${translateZ}px)`,
    `rotate(${(rotation ?? 0) * (nextUseYUp ? -1 : 1)}deg)`,
    `rotateY(${rotationY ?? 0}deg)`,
    `rotateX(${-(rotationX ?? 0)}deg)`,
    `scale(${scale ?? 1})`,
  ];

  const common: React.CSSProperties = {
    position: "absolute",
    left: 0,
    top: useYUp ? "100%" : 0,
    width,
    height,
    transform: transforms.join(" "),
    transformOrigin: `${anchor.x * 100}% ${transformOriginY}%`,
    backfaceVisibility: "visible",
    display: layer.visible === false ? "none" : undefined,
    opacity:
      typeof opacity === "number"
        ? Math.max(0, Math.min(1, opacity))
        : undefined,
    pointerEvents: "none",
    ...borderStyle,
    ...(typeof layer.cornerRadius === "number"
      ? { borderRadius: layer.cornerRadius }
      : {}),
    overflow: layer.masksToBounds ? "hidden" : "visible",
    mixBlendMode: (blendModes[layer.blendMode || "normalBlendMode"]?.css ??
      "normal") as React.CSSProperties["mixBlendMode"],
    zIndex: layer.name === "BACKGROUND" ? -1 : 0,
  };

  if (layer.filters) {
    let filterString = "";
    const currentFilters = layer.filters.filter((f) => f.enabled);
    for (const filter of currentFilters) {
      if (filter.type === "gaussianBlur") {
        filterString += `blur(${filter.value}px) `;
      } else if (filter.type === "colorContrast") {
        filterString += `contrast(${filter.value}) `;
      } else if (filter.type === "colorHueRotate") {
        filterString += `hue-rotate(${filter.value}deg) `;
      } else if (filter.type === "colorInvert") {
        filterString += "invert(100%) ";
      } else if (filter.type === "colorSaturate") {
        filterString += `saturate(${filter.value}) `;
      } else if (filter.type === "CISepiaTone") {
        filterString += `sepia(${filter.value}) `;
      }
    }
    common.filter = filterString.trim();
  }

  let style: React.CSSProperties = {
    ...common,
    ...bgStyleFor({
      ...layer,
      backgroundColor,
    }),
  };

  if (layer.type === "shape") {
    const s = layer as ShapeLayer;
    const corner = layer.cornerRadius as number | undefined;
    const legacy = s.radius;
    const borderRadius = s.shape === "circle" ? 9999 : corner ?? legacy ?? 0;
    style = backgroundColor
      ? { ...style, borderRadius }
      : { ...style, background: s.fill, borderRadius };
  }

  if (layer.type === "transform") {
    style = {
      ...style,
      transform: [style.transform, transformString].filter(Boolean).join(" "),
      transformStyle: "preserve-3d",
      perspective: layer.perspective ? `${layer.perspective}px` : "",
      perspectiveOrigin: `${anchor.x * 100}% ${transformOriginY}%`,
    };
  }

  if (layer.type === "replicator") {
    style = {
      ...style,
      transformStyle: "preserve-3d",
      perspective: layer.perspective ? `${layer.perspective}px` : "",
      perspectiveOrigin: `${anchor.x * 100}% ${transformOriginY}%`,
    };
  }

  return (
    <div id={layer.id} style={style} data-y-up={useYUp}>
      {layer.type === "liquidGlass" && (
        <LiquidGlassRenderer
          width={layer.size.w}
          height={layer.size.h}
          radius={layer.cornerRadius || 0}
        />
      )}
      {layer.type === "text" && <TextRenderer layer={layer} />}
      {layer.type === "image" && <ImageRenderer layer={layer} />}
      {layer.type === "video" && <VideoRenderer layer={layer} />}
      {layer.type === "gradient" && (
        <GradientRenderer
          layer={layer}
          animatedColors={animationOverrides["colors"]}
        />
      )}
      {layer.type === "emitter" && (
        <EmitterCanvas layer={layer} useYUp={nextUseYUp} />
      )}
      {layer.type !== "replicator" &&
        layer.type !== "video" &&
        renderChildren(layer, nextUseYUp)}
      {layer.type === "replicator" && (
        <ReplicatorRenderer
          layer={layer}
          gyroX={gyroX}
          gyroY={gyroY}
          nextUseYUp={nextUseYUp}
          useGyroControls={useGyroControls}
          transformOriginY={transformOriginY}
          anchor={anchor}
        />
      )}
    </div>
  );
}
