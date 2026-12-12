export const PLAYER_SPEED_KEY = "rf_companion_player_speed";
export const PLAYER_LOOP_KEY = "rf_companion_player_loop";
export const PLAYER_SB_KEY = "rf_companion_sb_enabled";
export const LIB_SORT_KEY = "rf_companion_lib_sort";

export function readLS(key: string, fallback: string): string {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function writeLS(key: string, val: string) {
  try { localStorage.setItem(key, val); } catch {}
}

export function readStoredSpeed() {
  const v = parseFloat(readLS(PLAYER_SPEED_KEY, "1"));
  return Number.isFinite(v) && v > 0 ? v : 1;
}
export function readStoredLoop() {
  const r = readLS(PLAYER_LOOP_KEY, "false");
  return r === "1" || r === "true";
}
export function readStoredSbEnabled() {
  const r = readLS(PLAYER_SB_KEY, "1");
  return r !== "0" && r !== "false";
}
