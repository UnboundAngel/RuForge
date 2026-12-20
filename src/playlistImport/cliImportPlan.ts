import { type ParsedImport, parseImport } from "./parseImport";

export type CliImportPlan =
  /** The terminal already checked the file, so this only fires if the two parsers disagree. */
  | { kind: "paste"; draft: string; error: string }
  | { kind: "review"; parsed: ParsedImport };

/**
 * A terminal import always starts a new playlist (`targetId: null`), never adds to the one a previous
 * review was aimed at. The terminal checks the file with a Rust copy of these rules; this parser stays
 * the source of truth, so a file it rejects lands in the paste box with the error to fix in place.
 */
export function planCliImport(text: string): CliImportPlan {
  const r = parseImport(text);
  if (r.ok) return { kind: "review", parsed: r.value };
  return { kind: "paste", draft: text, error: r.error };
}
