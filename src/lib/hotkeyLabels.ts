import { isMacPlatform } from "./shortcutLabels";
import type { HotkeyChord } from "./hotkeys";

const CODE_LABELS: Record<string, string> = {
  Space: "Space",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  Escape: "Esc",
  Enter: "Enter",
  Backspace: "Backspace",
  Delete: "Del",
  Insert: "Ins",
  PageUp: "PgUp",
  PageDown: "PgDn",
  Home: "Home",
  End: "End",
  Tab: "Tab",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadDecimal: "Num .",
  NumpadEnter: "Num Enter",
};

export function codeLabel(code: string): string {
  if (CODE_LABELS[code]) return CODE_LABELS[code]!;
  const key = code.match(/^Key([A-Z])$/);
  if (key) return key[1]!;
  const digit = code.match(/^Digit(\d)$/);
  if (digit) return digit[1]!;
  const num = code.match(/^Numpad(\d)$/);
  if (num) return `Num ${num[1]}`;
  return code;
}

export function modifierLabel(m: string): string {
  const mac = isMacPlatform();
  if (m === "Mod") return mac ? "⌘" : "Ctrl";
  if (m === "Alt") return mac ? "⌥" : "Alt";
  if (m === "Shift") return mac ? "⇧" : "Shift";
  return m;
}

/** One label per key, for keycap rendering. */
export function chordKeyLabels(chord: HotkeyChord): string[] {
  const parts = chord.split("+");
  const code = parts.pop() ?? "";
  return [...parts.map(modifierLabel), codeLabel(code)];
}

/** Tooltip text, e.g. `Ctrl+Shift+M`. */
export function formatChord(chord: HotkeyChord): string {
  return chordKeyLabels(chord).join("+");
}
