import "../../styles/music-drag.css";
import type { DragEvent, PointerEvent } from "react";
import { localThumbSrc } from "@/lib/localImageSrc";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { trackArtistLabel } from "./musicPlaylists";
import { beginMusicPointerDrag } from "./add-songs/musicPointerDrag";
import MUSIC_MISSING_COVER_SRC from "@/assets/missing-cover.svg";

export type MusicDragGhost = {
  title: string;
  subtitle: string;
  cover: string | null;
  /** Tried in order when the cover fails to load. */
  fallbacks?: string[];
  /** Artists wear round art, like everywhere else. */
  round?: boolean;
  /** Covers fanned out behind the first one when several songs are dragged. */
  stack?: (string | null)[];
};

function stackLayer(cover: string | null, depth: number): HTMLElement {
  const img = document.createElement("img");
  img.className = "rf-music-drag-ghost-cover rf-music-drag-ghost-stacked";
  img.alt = "";
  img.style.setProperty("--depth", String(depth));
  img.onerror = () => {
    img.onerror = null;
    img.src = MUSIC_MISSING_COVER_SRC;
  };
  img.src = cover ? localThumbSrc(cover) : MUSIC_MISSING_COVER_SRC;
  return img;
}

export function buildMusicDragGhost({ title, subtitle, cover, fallbacks = [], round, stack = [] }: MusicDragGhost): HTMLElement {
  const card = document.createElement("div");
  card.className = "rf-music-drag-ghost";

  const covers = document.createElement("div");
  covers.className = "rf-music-drag-ghost-covers";
  stack.slice(0, 2).forEach((c, i, all) => covers.appendChild(stackLayer(c, all.length - i)));
  card.appendChild(covers);

  const thumb = document.createElement("img");
  thumb.className = "rf-music-drag-ghost-cover";
  thumb.alt = "";
  if (round) thumb.style.borderRadius = "9999px";
  const rest = [...fallbacks];
  thumb.onerror = () => {
    const next = rest.shift();
    thumb.src = next ? localThumbSrc(next) : MUSIC_MISSING_COVER_SRC;
  };
  thumb.src = cover ? localThumbSrc(cover) : MUSIC_MISSING_COVER_SRC;
  covers.appendChild(thumb);

  const text = document.createElement("div");
  text.className = "rf-music-drag-ghost-text";
  const titleEl = document.createElement("div");
  titleEl.className = "rf-music-drag-ghost-title";
  titleEl.textContent = title;
  text.appendChild(titleEl);
  // Always present: it names the drop target while the card is over one.
  const sub = document.createElement("div");
  sub.className = "rf-music-drag-ghost-artist";
  sub.textContent = subtitle;
  text.appendChild(sub);
  card.appendChild(text);
  return card;
}

/** The card for one dragged song: cover, title, artist. */
export function musicTrackDragGhost(file: MediaFile): MusicDragGhost {
  return {
    title: file.canonicalTitle ?? file.name,
    subtitle: trackArtistLabel(file),
    cover: bestCoverPath(file),
  };
}

/** One song gets its own card; several get stacked covers and a count. */
export function musicTracksDragGhost(files: MediaFile[]): MusicDragGhost {
  const [first, ...rest] = files;
  if (!first) return { title: "", subtitle: "", cover: null };
  if (rest.length === 0) return musicTrackDragGhost(first);
  return {
    title: `${files.length} songs`,
    subtitle: [first, ...rest.slice(0, 1)].map((f) => f.canonicalTitle ?? f.name).join(", ") + (rest.length > 1 ? "…" : ""),
    cover: bestCoverPath(first),
    stack: rest.slice(0, 2).map((f) => bestCoverPath(f)),
  };
}

/** Drag props for a single-song row: drops on Your Library playlists and Liked Songs. No file: no props. */
export function musicTrackDragProps(file: MediaFile | null | undefined) {
  if (!file) return {};
  return {
    onPointerDown: (e: PointerEvent) =>
      beginMusicPointerDrag(e, () => ({
        payload: { kind: "paths", paths: [file.path] },
        ghost: musicTrackDragGhost(file),
      })),
    // Cover images would start a native image drag and steal the pointer.
    onDragStartCapture: (e: DragEvent) => e.preventDefault(),
  };
}
