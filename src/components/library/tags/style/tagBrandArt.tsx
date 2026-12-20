import { useId, type JSX } from "react";
import type { TagColorId, TagIconId } from "@/lib/tagStyle";
import { brandDarkTile, brandPath } from "./tagBrands";

type ArtProps = { size?: number; bare?: boolean; className?: string };

// The marks inset by the same fifth as the one-color glyphs, so the two kinds sit evenly in a row.
const BOX = "-2.5 -2.5 29 29";

// TikTok's note is three offset copies: cyan behind, red behind, white on top.
const TIKTOK_LAYERS = [
  ["#25f4ee", -0.55],
  ["#fe2c55", 0.55],
  ["#ffffff", 0],
] as const;

function TileArt({ id, tile, size = 16, bare, className }: ArtProps & { id: TagIconId; tile: string }) {
  const d = brandPath(id);
  const layers = id === "tiktok" ? TIKTOK_LAYERS : ([["#ffffff", 0]] as const);
  // On a tile surface the surface is already the app's tile; anywhere else the glyph brings its own.
  const [inset, mark] = bare ? [2.5, 24] : [6, 17];
  return (
    <svg viewBox="0 0 29 29" width={size} height={size} className={className} aria-hidden>
      {bare ? null : <rect width="29" height="29" rx="7" fill={tile} />}
      <svg x={inset} y={inset} width={mark} height={mark} viewBox="0 0 24 24">
        {layers.map(([fill, shift]) => (
          <path key={fill} d={d} fill={fill} transform={`translate(${shift} ${shift})`} />
        ))}
      </svg>
    </svg>
  );
}

function InstagramArt({ size = 16, className }: ArtProps) {
  const id = useId();
  return (
    <svg viewBox={BOX} width={size} height={size} className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ffd600" />
          <stop offset="0.3" stopColor="#ff7a00" />
          <stop offset="0.55" stopColor="#ff0069" />
          <stop offset="0.8" stopColor="#d300c5" />
          <stop offset="1" stopColor="#7638fa" />
        </linearGradient>
      </defs>
      <path d={brandPath("instagram")} fill={`url(#${id})`} />
    </svg>
  );
}

function ChromeArt({ size = 16, className }: ArtProps) {
  return (
    <svg viewBox="-26.7 -26.7 309.4 309.4" width={size} height={size} className={className} aria-hidden>
      <path fill="#229342" d="M35.9 93C30.6 83.8 24.3 74.1 17.2 64 5.9 83.5 0 105.5 0 128 0 150.5 5.9 172.6 17.1 192 28.4 211.5 44.5 227.6 64 238.9 83.5 250.1 105.5 256 128 256 139.8 239.5 147.8 227.6 152 220.3 160.1 206.2 170.6 186.1 183.4 160 177.8 169.7 169.7 177.8 160 183.4 140.2 194.9 115.8 194.9 96 183.4 86.3 177.8 78.2 169.7 72.6 160 55.1 127.5 42.9 105.1 35.9 93Z" />
      <path fill="#fbc116" d="M128 256C150.5 256 172.6 250.1 192 238.9 211.5 227.6 227.6 211.5 238.9 192 250.1 172.5 256 150.5 256 128 256 105.5 250.1 83.5 238.8 64 214.6 61.6 196.7 60.4 185.2 60.4 172.1 60.4 153 61.6 128 64 139.2 64 150.3 67 160 72.6 169.7 78.2 177.8 86.3 183.4 96 194.9 115.8 194.9 140.2 183.4 160L128 256Z" />
      <path fill="#e33b2e" d="M128 64H238.8C227.6 44.5 211.5 28.4 192 17.1 172.5 5.9 150.5 0 128 0 105.5 0 83.5 5.9 64 17.2 44.5 28.4 28.4 44.6 17.2 64L72.6 160C61.1 140.2 61.1 115.8 72.6 96 78.2 86.3 86.3 78.2 96 72.6 105.7 67 116.8 64 128 64Z" />
      <circle cx="128" cy="128" r="71.2" fill="#fff" />
      <circle cx="128" cy="128" r="50.7" fill="#1a73e8" />
    </svg>
  );
}

function FigmaArt({ size = 16, className }: ArtProps) {
  return (
    <svg viewBox="-106.7 -42.7 469.4 469.4" width={size} height={size} className={className} aria-hidden>
      <path fill="#0acf83" d="M64 384c35.3 0 64-28.7 64-64v-64H64c-35.3 0-64 28.7-64 64s28.7 64 64 64Z" />
      <path fill="#a259ff" d="M0 192c0-35.3 28.7-64 64-64h64v128H64c-35.3 0-64-28.7-64-64Z" />
      <path fill="#f24e1e" d="M0 64C0 28.7 28.7 0 64 0h64v128H64C28.7 128 0 99.3 0 64Z" />
      <path fill="#ff7262" d="M128 0h64c35.3 0 64 28.7 64 64s-28.7 64-64 64h-64V0Z" />
      <circle cx="192" cy="192" r="64" fill="#1abcfe" />
    </svg>
  );
}

type Art = (props: ArtProps) => JSX.Element;

const MULTI_COLOR: Partial<Record<TagIconId, Art>> = {
  instagram: InstagramArt,
  chrome: ChromeArt,
  figma: FigmaArt,
};

// One component per app, so a re-render never hands React a new type and remounts the icon.
const tileArts = new Map<TagIconId, Art>();

function tileArt(icon: TagIconId, tile: string): Art {
  let art = tileArts.get(icon);
  if (!art) {
    art = (props: ArtProps) => <TileArt id={icon} tile={tile} {...props} />;
    tileArts.set(icon, art);
  }
  return art;
}

/**
 * With no color picked an app icon shows as the app itself: multi-color marks in their own colors,
 * and the black-mark apps on their own tile. `bare` drops that tile where the surface already is one.
 */
export function tagBrandArt(icon: TagIconId | undefined, color: TagColorId | undefined) {
  if (color || !icon) return undefined;
  const tile = brandDarkTile(icon);
  return tile ? tileArt(icon, tile) : MULTI_COLOR[icon];
}
