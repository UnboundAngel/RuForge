import { convertFileSrc } from "@tauri-apps/api/core";
import { CELL_H, CELL_W, SHEET_H, SHEET_W, pickSpriteCell } from "./scrubSpriteGrid";

export function ScrubberHoverThumb({
  hoverTimeSec,
  duration,
  spritePaths,
  displayWidth,
  className = "",
}: {
  hoverTimeSec: number;
  duration: number;
  spritePaths: string[];
  displayWidth: number;
  className?: string;
}) {
  const picked = pickSpriteCell(hoverTimeSec, duration, spritePaths);
  if (!picked) return null;
  const { path, col, row } = picked;
  const scale = displayWidth / CELL_W;
  const displayHeight = CELL_H * scale;

  return (
    <div
      className={`overflow-hidden rounded-xl bg-black ${className}`}
      style={{ width: displayWidth, height: displayHeight }}
    >
      {/* img, not CSS background-image: item folders often end with # and url() treats # as a fragment */}
      <img
        src={convertFileSrc(path)}
        alt=""
        draggable={false}
        className="max-w-none pointer-events-none select-none"
        style={{
          width: SHEET_W * scale,
          height: SHEET_H * scale,
          marginLeft: -col * CELL_W * scale,
          marginTop: -row * CELL_H * scale,
        }}
      />
    </div>
  );
}
