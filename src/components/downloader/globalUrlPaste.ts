import { extractYouTubeUrlFromText } from "../../youtubeUrl";

export type GlobalUrlPasteContext = {
  /** Downloads is open and no dialog sits on top of it. */
  downloadsShowing: boolean;
  /** Text fields keep their own paste, the link box included. */
  inTextField: boolean;
  /** A loaded link, a running download or a narrow window swaps the link box out. */
  fieldShown: boolean;
};

/** The link a Ctrl+V outside the link box puts in it, or null to leave the paste alone. */
export function globalPasteUrl(text: string, ctx: GlobalUrlPasteContext): string | null {
  if (!ctx.downloadsShowing || ctx.inTextField || !ctx.fieldShown) return null;
  return extractYouTubeUrlFromText(text);
}
