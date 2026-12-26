import type { RefObject } from "react";
import { MARK_COLORS } from "./doc/markTypes";
import { textInk } from "./render/drawMark";
import { TEXT_PAD, textFont, textLayout, type TextMark } from "./render/textLayout";

type Props = {
  mark: TextMark;
  u: number;
  /** Screen px per image px. */
  k: number;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onCommit(value: string): void;
};

/** Textarea over the edited mark, set exactly like the render so opening and committing never shift the text. */
export function TextMarkEditor({ mark, u, k, inputRef, onCommit }: Props) {
  const lay = textLayout(mark, u);
  const ink = textInk(mark);
  const fit = (el: HTMLTextAreaElement) => {
    const b = textLayout({ ...mark, text: el.value }, u);
    // A spare em on unwrapped text so the caret never pushes the last glyph onto a new line.
    el.style.width = `${(b.box.w + (mark.wrap === null ? b.size : 0)) * k}px`;
    el.style.height = `${b.box.h * k}px`;
  };
  return (
    <textarea
      data-rf-text-editor
      ref={(el) => {
        inputRef.current = el;
        if (!el) return;
        fit(el);
        if (el === document.activeElement) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }}
      defaultValue={mark.text}
      spellCheck={false}
      className="absolute m-0 resize-none overflow-hidden border-0 outline-none"
      style={{
        left: lay.box.x * k,
        top: lay.box.y * k,
        padding: (mark.x - lay.box.x) * k,
        font: textFont(lay.size * k),
        lineHeight: `${lay.lineH * k}px`,
        color: ink,
        caretColor: ink,
        background: mark.bg ? MARK_COLORS[mark.color] : "transparent",
        borderRadius: TEXT_PAD * lay.size * k,
        whiteSpace: mark.wrap === null ? "pre" : "pre-wrap",
      }}
      onInput={(e) => fit(e.currentTarget)}
      onKeyDown={(e) => {
        // Editor hotkeys listen on window; typing must never reach them.
        e.stopPropagation();
        if (e.key !== "Escape" && !(e.key === "Enter" && e.ctrlKey)) return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
      // Switching windows blurs too; only a blur inside the app ends the edit.
      onBlur={(e) => document.hasFocus() && onCommit(e.currentTarget.value)}
    />
  );
}
