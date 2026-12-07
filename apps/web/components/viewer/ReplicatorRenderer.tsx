import { ReplicatorLayer } from "@/lib/ca/types";
import { LayerRenderer } from "./LayerRenderer";
import { useTimeline } from "@/context/TimelineContext";

export default function ReplicatorRenderer({
  layer,
  gyroX,
  gyroY,
  useGyroControls,
  transformOriginY,
  nextUseYUp,
  anchor,
}: {
  layer: ReplicatorLayer;
  gyroX: number;
  gyroY: number;
  useGyroControls: boolean;
  transformOriginY: number;
  nextUseYUp: boolean;
  anchor: { x: number; y: number };
}) {
  const { currentTime } = useTimeline();
  const instanceCount = layer.instanceCount ?? 1;
  const instanceTranslation = layer.instanceTranslation ?? { x: 0, y: 0, z: 0 };
  const instanceRotation = layer.instanceRotation ?? 0;
  const instanceDelay = layer.instanceDelay ?? 0;
  const replicatorFlipped = (layer.geometryFlipped ?? 0) === 1;

  return Array.from({ length: instanceCount }, (_, i) => {
    const translateX = instanceTranslation.x * i;
    const translateY = replicatorFlipped
      ? instanceTranslation.y * i
      : -(instanceTranslation.y * i);
    const translateZ = instanceTranslation.z * i;
    const rotationZ = instanceRotation * i;

    const shouldShow =
      instanceDelay === 0 || currentTime / 1000 >= i * instanceDelay;

    return (
      <div
        key={`instance-${i}`}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
          transform: `translate3d(${translateX}px, ${translateY}px, ${translateZ}px) rotate(${rotationZ}deg)`,
          transformOrigin: `${anchor.x * 100}% ${transformOriginY}%`,
          pointerEvents: "none",
          display: shouldShow ? undefined : "none",
          transformStyle: "preserve-3d",
        }}
      >
        {layer.children?.map((c) => (
          <LayerRenderer
            key={`${c.id}-instance-${i}`}
            layer={{ ...c, id: `${c.id}${i > 0 ? `-${i}` : ""}` }}
            useYUp={nextUseYUp}
            gyroX={gyroX}
            gyroY={gyroY}
            useGyroControls={useGyroControls}
            delayMs={instanceDelay * 1000 * i}
          />
        ))}
      </div>
    );
  });
}
