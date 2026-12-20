import { AlignLeft, Clock, ListTree, type LucideIcon } from "lucide-react";
import { hasTranscriptChapters, type TranscriptVariant } from "@/copyTranscript";
import type { MediaFile } from "@/types";

const TRANSCRIPT_ROWS: ReadonlyArray<readonly [TranscriptVariant, string, LucideIcon]> = [
  ["plain", "Copy transcript", AlignLeft],
  ["timestamped", "Copy with timestamps", Clock],
  ["markdown", "Copy by chapter", ListTree],
];

/** The transcript copies this file offers; by chapter only when it has chapters. */
export function transcriptRowsFor(file: MediaFile): typeof TRANSCRIPT_ROWS {
  return TRANSCRIPT_ROWS.filter(([v]) => v !== "markdown" || hasTranscriptChapters(file));
}
