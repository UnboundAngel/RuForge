import { useEffect, useRef, useState, type RefObject } from "react";
import { Search, X } from "../icons";

/** A drag or wheel on the page closes the keyboard, like every native search. Scroll events are not used: the keyboard opening scrolls the page too. */
function useBlurOnScroll(input: RefObject<HTMLInputElement | null>, active: boolean) {
  useEffect(() => {
    const el = input.current;
    const scroller = el?.closest<HTMLElement>(".ph-scroll");
    if (!active || !el || !scroller) return;
    const blur = (e: Event) => {
      if (e.target !== el) el.blur();
    };
    scroller.addEventListener("touchmove", blur, { passive: true });
    scroller.addEventListener("wheel", blur, { passive: true });
    return () => {
      scroller.removeEventListener("touchmove", blur);
      scroller.removeEventListener("wheel", blur);
    };
  }, [input, active]);
}

type Props = {
  value: string;
  placeholder: string;
  onChange: (q: string) => void;
  /** Enter, the keyboard's search key. */
  onSubmit: () => void;
};

export function SearchField({ value, placeholder, onChange, onSubmit }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  useBlurOnScroll(input, focused);

  return (
    <div className="ph-sf ph-pad-x">
      <label className="ph-sf-field">
        <Search size={18} strokeWidth={2.25} />
        <input
          ref={input}
          className="ph-sf-input"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            onSubmit();
            e.currentTarget.blur();
          }}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Search your library"
        />
        {value ? (
          <button
            type="button"
            className="ph-sf-clear"
            onClick={() => {
              onChange("");
              input.current?.focus();
            }}
            aria-label="Clear search"
          >
            <X size={16} strokeWidth={2.25} />
          </button>
        ) : null}
      </label>
      {focused || value ? (
        <button
          type="button"
          className="ph-sf-cancel"
          // Keeps the field focused through the tap, or the button would unmount before its click lands.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            input.current?.blur();
          }}
        >
          Cancel
        </button>
      ) : null}
    </div>
  );
}
