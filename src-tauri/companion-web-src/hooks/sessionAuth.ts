import type { SessionState } from "../types";

export const SESSION_GATE_CODES = new Set(["session-lost", "expired", "unpaired"]);

export function readPairingCode(): string | null {
  try {
    const code = new URLSearchParams(window.location.search).get("c");
    return code?.trim() || null;
  } catch {
    return null;
  }
}

export function sessionStateForAuthCode(code: string): SessionState {
  if (code === "no_session") return "unpaired";
  if (code === "invalid_session" || code === "session_revoked") return "session-lost";
  if (code === "expired" || code === "invalid_pairing_code") return "expired";
  if (SESSION_GATE_CODES.has(code)) return code as SessionState;
  return "session-lost";
}
