import { trackCoverPathChain } from "@/albumCoverPath";
import { isLocalImageKnownMissing, localImageSrc } from "@/lib/localImageSrc";
import type { GalleryEntry, MediaFile } from "@/types";
import type { RecapBundle } from "../types";
import { print, toPlate, type Look, type Plate } from "./ink";
import { isFromYear, pickCovers } from "./pickCovers";

export const TILES = 80;
/** The share card has 20 squares, some of them always taken by numbers. */
const CARD_TILES = 14;
const SMALL = 300;
/** Film frames and song covers show at up to 340 units. */
const MEDIUM = 480;
const LOAD_TIMEOUT_MS = 6000;
const LOADERS = 6;

export type Prints = Partial<Record<Look, HTMLCanvasElement>>;

/** The covers that act in the slideshow. Everything but `prints` holds tile indexes. */
export type Cast = {
  /** Empty when the library has no usable cover; slides then draw flat squares. */
  prints: Prints[];
  /** Every small cover was downloaded in the recap's year. */
  fromYear: boolean;
  first: number | null;
  artist: number | null;
  songs: (number | null)[];
  more: number[];
  videos: number[];
  day: number | null;
  dayFiles: number[];
  card: number[];
};

export const NO_CAST: Cast = {
  prints: [], fromYear: false, first: null, artist: null, songs: [], more: [], videos: [], day: null, dayFiles: [], card: [],
};

async function loadImage(path: string): Promise<HTMLImageElement | null> {
  if (isLocalImageKnownMissing(path)) return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = localImageSrc(path);
  const loaded = img.decode().then(() => img, () => null);
  return Promise.race([loaded, new Promise<null>((r) => setTimeout(r, LOAD_TIMEOUT_MS, null))]);
}

function square(img: HTMLImageElement, size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
}

/** The first of the file's pictures that is big enough, else its biggest. Only `grow` enlarges a small one. */
async function loadPlate(file: MediaFile, size: number, grow = true): Promise<Plate | null> {
  let best: { img: HTMLImageElement; side: number } | null = null;
  for (const path of trackCoverPathChain(file)) {
    const img = await loadImage(path);
    if (!img?.naturalWidth) continue;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (side > (best?.side ?? 0)) best = { img, side };
    if (side >= size) break;
  }
  if (!best) return null;
  const px = grow ? size : Math.min(size, best.side);
  return toPlate(square(best.img, px), px);
}

/** Loads and prints everything up front, so nothing is missing or decoding while slides move. */
export async function castCovers(data: RecapBundle, entries: GalleryEntry[], pause: () => Promise<void>): Promise<Cast> {
  const picks = pickCovers(data, entries);
  const plates = new Map<MediaFile, Plate>();
  const shownBig = new Set([...picks.songs, ...picks.videos]);
  const queue = [
    ...new Set([picks.first, picks.artist, ...picks.songs, ...picks.more, ...picks.videos, ...picks.dayFiles, ...picks.pool]),
  ].filter((f): f is MediaFile => f !== null);
  await Promise.all(
    Array.from({ length: LOADERS }, async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        const plate = await loadPlate(f, shownBig.has(f) ? MEDIUM : SMALL);
        if (plate) plates.set(f, plate);
        await pause();
      }
    }),
  );

  const tiles: MediaFile[] = [];
  const own = (f: MediaFile | null) => (f && plates.has(f) ? tiles.push(f) - 1 : null);
  /** Shares tiles between slides, but never within one group: a slide needs each of its covers separately. */
  const group = (files: (MediaFile | null)[]) => {
    const used = new Set<number>();
    return files.map((f) => {
      if (!f || !plates.has(f)) return null;
      let i = tiles.findIndex((t, n) => t === f && !used.has(n));
      if (i < 0) i = tiles.push(f) - 1;
      used.add(i);
      return i;
    });
  };
  const found = (files: MediaFile[]) => group(files).filter((i): i is number => i !== null);

  const first = own(picks.first);
  const artist = own(picks.artist);
  const songs = group(picks.songs);
  const more = found(picks.more);
  const videos = found(picks.videos).slice(0, 10);
  const pool = picks.pool.filter((f) => plates.has(f));
  const day = own(picks.dayFiles.find((f) => plates.has(f)) ?? pool[pool.length >> 1] ?? null);
  const dayFiles = found(picks.dayFiles).slice(0, 21);

  const taken = new Set(tiles);
  const fresh = pool.filter((f) => !taken.has(f));
  const fill = [...fresh, ...[...plates.keys()].filter((f) => taken.has(f))];
  for (let n = 0; fill.length && tiles.length < TILES; n++) tiles.push(fill[n % fill.length]);

  const special = new Set([first, artist, day]);
  const cardFiles = new Set<MediaFile>();
  const card: number[] = [];
  const candidates = tiles.map((_, i) => i).filter((i) => !special.has(i)).reverse();
  for (const i of candidates) {
    if (card.length >= CARD_TILES || cardFiles.has(tiles[i])) continue;
    cardFiles.add(tiles[i]);
    card.push(i);
  }
  for (const i of candidates) if (card.length < CARD_TILES && !card.includes(i)) card.push(i);

  const prints: Prints[] = [];
  for (const [i, f] of tiles.entries()) {
    const plate = plates.get(f)!;
    prints.push({ paper: await print(plate, "paper", pause), red: await print(plate, "red", pause) });
    if (card.includes(i)) prints[i].solid = await print(plate, "solid", pause);
  }
  const big = async (i: number | null, size: number, look: Look, grow?: boolean) => {
    const plate = i !== null ? await loadPlate(tiles[i], size, grow) : null;
    if (i !== null && plate) prints[i][look] = await print(plate, look, pause);
  };
  await big(first, 1200, "smooth", false);
  await big(artist, 1080, "dots");
  await big(artist, 640, "solid");
  await big(day, 1080, "dots");

  return {
    prints,
    fromYear: tiles.every((f) => isFromYear(f, data.year)),
    first,
    artist,
    songs,
    more,
    videos,
    day,
    dayFiles,
    card,
  };
}
