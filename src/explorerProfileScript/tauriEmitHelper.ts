/**
 * Emits a Tauri event using __TAURI_INTERNALS__ (always present in Tauri v2 child
 * webviews, even on external URLs like music.youtube.com) with a fallback to the
 * legacy window.__TAURI__.event API (only available when withGlobalTauri is set).
 *
 * Usage: inline `${tauriEmitHelperCode()}` at the top of any injected IIFE, then
 * call `__rf_tauri_emit(eventName, payload)` or check `if (!__rf_tauri_emit) return;`.
 */
export function tauriEmitHelperCode(): string {
  return `var __rf_tauri_emit = (function() {
    try {
      var _ti = window.__TAURI_INTERNALS__;
      if (_ti && typeof _ti.invoke === 'function') {
        return function(ev, pl) {
          _ti.invoke('plugin:event|emit', { event: ev, payload: pl, target: { kind: 'Any' } });
        };
      }
    } catch (_e) {}
    try {
      var _te = window.__TAURI__ && window.__TAURI__.event;
      if (_te && typeof _te.emit === 'function') {
        return function(ev, pl) { _te.emit(ev, pl); };
      }
    } catch (_e2) {}
    return null;
  })();`;
}
