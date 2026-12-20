import type { DevCaptureAnnotateTool, DevCaptureSegment } from "../../lib/devCapturesTypes";

type SegmentTool = "line" | "arrow" | "box";

export function isSegmentTool(tool: DevCaptureAnnotateTool): tool is SegmentTool {
  return tool === "line" || tool === "arrow" || tool === "box";
}

export function segmentBox(seg: DevCaptureSegment) {
  const x = Math.min(seg.x1, seg.x2);
  const y = Math.min(seg.y1, seg.y2);
  return {
    x,
    y,
    w: Math.abs(seg.x2 - seg.x1),
    h: Math.abs(seg.y2 - seg.y1),
  };
}
