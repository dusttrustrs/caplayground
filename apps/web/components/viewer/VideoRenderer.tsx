import { useTimeline } from "@/context/TimelineContext";
import { AnyLayer, VideoLayer } from "@/lib/ca/types";
import {
  useViewer,
  useViewerStateTransition,
  useViewerVideoFrames,
} from "./ViewerContext";

interface VideoRendererProps {
  layer: VideoLayer;
}

function useChildZProbe(child: AnyLayer): number {
  const transition = useViewerStateTransition(child);
  return transition.zPosition ?? 0;
}

function SyncFrameCandidate({
  child,
  index,
  onScore,
}: {
  child: AnyLayer;
  index: number;
  onScore?: (index: number, z: number) => void;
}) {
  void onScore;
  void index;
  useChildZProbe(child);
  return null;
}

function SyncWithStateRenderer({
  video,
  frames,
}: {
  video: VideoLayer;
  frames: Map<number, string>;
}) {
  const { resolveAssetUrl } = useViewer();
  const children = video.children || [];
  if (children.length === 0) return null;

  const childrenWithAnimatedZ = children.map((child, idx) => {
    // Length of video.children is constant for a loaded CAML document
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const transition = useViewerStateTransition(child);
    return {
      child,
      index: idx,
      animatedZPosition: transition.zPosition ?? 0,
    };
  });

  const topChildData = [...childrenWithAnimatedZ].sort(
    (a, b) => (b.animatedZPosition ?? 0) - (a.animatedZPosition ?? 0)
  )[0];

  const topChild = topChildData?.child;
  if (!topChild || topChild.type !== "image") return null;

  const imageSrc =
    frames.get(topChildData.index) ?? resolveAssetUrl(topChild.src);
  if (!imageSrc) return null;

  return (
    <img
      src={imageSrc}
      alt={topChild.name}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "fill",
        maxWidth: "none",
        maxHeight: "none",
        borderRadius: video.cornerRadius,
      }}
      draggable={false}
    />
  );
}

void SyncFrameCandidate;

export default function VideoRenderer({ layer: video }: VideoRendererProps) {
  const { currentTime } = useTimeline();
  const frameCount = video.frameCount || 0;
  const fps = video.fps || 30;
  const duration = video.duration || (fps > 0 ? frameCount / fps : 0);
  const autoReverses = video.autoReverses || false;

  const frames = useViewerVideoFrames(
    frameCount,
    video.framePrefix || "",
    video.frameExtension || ""
  );

  if (frameCount <= 1) return null;

  if (video.syncWWithState) {
    return <SyncWithStateRenderer video={video} frames={frames} />;
  }

  if (duration <= 0) return null;

  let localT = (currentTime / 1000) % duration;
  if (autoReverses) {
    const cycle = duration * 2;
    const m = (currentTime / 1000) % cycle;
    localT = m <= duration ? m : cycle - m;
  }

  const frameIndex = Math.floor(localT * fps) % frameCount;
  const src = frames.get(frameIndex);

  if (!src) return null;
  return (
    <img
      src={src}
      alt={video.name}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "fill",
        maxWidth: "none",
        maxHeight: "none",
        borderRadius: video.cornerRadius,
      }}
      draggable={false}
    />
  );
}
