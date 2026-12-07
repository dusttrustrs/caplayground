import { AnyLayer, TextLayer } from "@/lib/ca/types";
import { clamp } from "@/lib/utils";

export function findById(
  layers: AnyLayer[],
  id: string | null | undefined
): AnyLayer | undefined {
  if (!id) return undefined;
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.children?.length) {
      const found = findById(l.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = hex.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return [0, 0, 0];
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function lerpColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(lerp(r1, r2, t));
  const g = Math.round(lerp(g1, g2, t));
  const bv = Math.round(lerp(b1, b2, t));
  return (
    "#" +
    [r, g, bv]
      .map((n) => clamp(n, 0, 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

export function getAnchor(layer: AnyLayer) {
  return {
    x: layer.anchorPoint?.x ?? 0.5,
    y: layer.anchorPoint?.y ?? 0.5,
  };
}

export const applyOverrides = (
  layers: AnyLayer[],
  overrides:
    | Record<
        string,
        Array<{ targetId: string; keyPath: string; value: string | number }>
      >
    | undefined,
  state: string | undefined
): AnyLayer[] => {
  if (!overrides || !state || state === "Base State") return layers;
  const rootCopy = structuredClone(layers);
  let list = overrides[state] || [];
  if ((!list || list.length === 0) && /\s(Light|Dark)$/.test(String(state))) {
    const base = String(state).replace(/\s(Light|Dark)$/, "");
    list = overrides[base] || [];
  }
  for (const o of list) {
    const target =
      findById(rootCopy, o.targetId?.trim()) || findById(rootCopy, o.targetId);
    if (!target) continue;
    const kp = (o.keyPath || "").toLowerCase();
    const v = o.value;
    if (kp === "position.y" && typeof v === "number") {
      target.position = { ...target.position, y: v };
    } else if (kp === "position.x" && typeof v === "number") {
      target.position = { ...target.position, x: v };
    } else if (kp === "zposition" && typeof v === "number") {
      target.zPosition = v;
    } else if (kp === "bounds.size.width" && typeof v === "number") {
      target.size = { ...target.size, w: v };
    } else if (kp === "bounds.size.height" && typeof v === "number") {
      target.size = { ...target.size, h: v };
    } else if (kp === "transform.scale.xy" && typeof v === "number") {
      target.scale = v;
    } else if (
      (kp === "transform.rotation" || kp === "transform.rotation.z") &&
      typeof v === "number"
    ) {
      target.rotation = v;
    } else if (kp === "transform.rotation.x" && typeof v === "number") {
      target.rotationX = v;
    } else if (kp === "transform.rotation.y" && typeof v === "number") {
      target.rotationY = v;
    } else if (kp === "opacity" && typeof v === "number") {
      target.opacity = v;
    } else if (kp === "cornerradius" && typeof v === "number") {
      target.cornerRadius = v;
    } else if (kp === "borderwidth" && typeof v === "number") {
      target.borderWidth = v;
    } else if (kp === "fontsize" && typeof v === "number") {
      (target as TextLayer).fontSize = v;
    } else if (kp === "backgroundcolor" && typeof v === "string") {
      target.backgroundColor = v;
    } else if (kp === "bordercolor" && typeof v === "string") {
      target.borderColor = v;
    } else if (kp === "color" && typeof v === "string") {
      (target as TextLayer).color = v;
    }
  }
  return rootCopy;
};
