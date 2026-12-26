import { OPEN_NOTE_EVENT } from "@/notifications/types";

export const RECAP_YEAR = 2026;
const LAST_SHOWN_YEAR = 2027;
export const NOTE_ID = `stats:year-${RECAP_YEAR}`;

export function entriesExpired(): boolean {
  return new Date().getFullYear() > LAST_SHOWN_YEAR;
}

export function openRecap(): void {
  window.dispatchEvent(new CustomEvent(OPEN_NOTE_EVENT, { detail: NOTE_ID }));
}
