import type { ImgHTMLAttributes, ReactNode } from "react";
import { useImageFallback, type ImageCandidates } from "./useImageFallback";

type FallbackImgProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> & {
  src: ImageCandidates;
  /** Candidates are local file paths, served through the asset protocol. */
  local?: boolean;
  /** With `local`: rendered at 128 CSS px or less, so a cached thumbnail is enough. */
  thumb?: boolean;
  /** Rendered instead of the img when there is nothing to show or every candidate failed. */
  fallback?: ReactNode;
};

/** The one img with a fallback: walks its candidates on error, then renders `fallback`. */
export function FallbackImg({ src, local, thumb, fallback = null, alt = "", draggable = false, ...img }: FallbackImgProps) {
  const { src: url, onError } = useImageFallback(src, { local, thumb });
  if (!url) return <>{fallback}</>;
  return <img {...img} src={url} alt={alt} draggable={draggable} onError={onError} />;
}
