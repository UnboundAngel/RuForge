import { isExtremeBackdropHex, parseHex, pixelLuminance } from "./prominentColor";

export type CoverAmbienceTheme = {
  canvasColor: string;
  headerScrim: string;
  onCanvasPrimary: string;
  onCanvasMuted: string;
  rowHoverBg: string;
  chipBg: string;
};

const FALLBACK_AMBIENCE: CoverAmbienceTheme = {
  canvasColor: "#161010",
  headerScrim: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, transparent 38%, #161010 94%)",
  onCanvasPrimary: "#ffffff",
  onCanvasMuted: "rgba(255, 255, 255, 0.55)",
  rowHoverBg: "rgba(255, 255, 255, 0.08)",
  chipBg: "rgba(255, 255, 255, 0.14)",
};

function headerScrimForCanvas(canvas: string): string {
  const rgb = parseHex(canvas);
  const lum = rgb ? pixelLuminance(rgb[0], rgb[1], rgb[2]) : 0.15;
  if (lum > 0.55) {
    return `linear-gradient(180deg, rgba(255,255,255,0.12) 0%, transparent 42%, ${canvas} 94%)`;
  }
  return `linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 36%, ${canvas} 94%)`;
}

function primaryTextForCanvas(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "#ffffff";
  return pixelLuminance(rgb[0], rgb[1], rgb[2]) > 0.55 ? "#111111" : "#ffffff";
}

function hoverOverlayForCanvas(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "rgba(255, 255, 255, 0.1)";
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return lum > 0.58 ? "rgba(0, 0, 0, 0.08)" : "rgba(255, 255, 255, 0.1)";
}

function chipOverlayForCanvas(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "rgba(255, 255, 255, 0.14)";
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return lum > 0.58 ? "rgba(0, 0, 0, 0.12)" : "rgba(255, 255, 255, 0.16)";
}

function mutedTextForCanvas(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "rgba(255, 255, 255, 0.55)";
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return lum > 0.58 ? "rgba(0, 0, 0, 0.52)" : "rgba(255, 255, 255, 0.58)";
}

export function buildCoverAmbienceTheme(hex: string | null): CoverAmbienceTheme {
  if (!hex || isExtremeBackdropHex(hex)) return FALLBACK_AMBIENCE;

  const rgb = parseHex(hex);
  if (!rgb) return FALLBACK_AMBIENCE;

  const canvas = hex;

  return {
    canvasColor: canvas,
    headerScrim: headerScrimForCanvas(canvas),
    onCanvasPrimary: primaryTextForCanvas(canvas),
    onCanvasMuted: mutedTextForCanvas(canvas),
    rowHoverBg: hoverOverlayForCanvas(canvas),
    chipBg: chipOverlayForCanvas(canvas),
  };
}
