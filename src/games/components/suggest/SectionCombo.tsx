import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus } from "lucide-react";
import { GUIDE_LIMITS, tidy } from "../../lib/guides";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./fieldClass";

/** Pick one of the game's sections or type a new one; the list is a house popover above the dialog. */
export function SectionCombo({
  id,
  sections,
  value,
  onChange,
  onBlur,
  onOpenChange,
  invalid,
}: {
  id: string;
  sections: string[];
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  onOpenChange: (open: boolean) => void;
  invalid?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpenState] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const listId = `${id}-list`;

  const q = tidy(value).toLowerCase();
  const exact = sections.some((s) => s.toLowerCase() === q);
  const matches = !q || exact ? sections : sections.filter((s) => s.toLowerCase().includes(q));
  const rows: { kind: "pick" | "new"; label: string }[] = [
    ...matches.map((s) => ({ kind: "pick" as const, label: s })),
    ...(q && !exact ? [{ kind: "new" as const, label: tidy(value) }] : []),
  ];

  const setOpen = (o: boolean) => {
    setOpenState(o);
    onOpenChange(o);
    if (o) setActive(Math.max(0, rows.findIndex((r) => r.label.toLowerCase() === q)));
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => inputRef.current && setRect(inputRef.current.getBoundingClientRect());
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  const openChange = useRef(onOpenChange);
  openChange.current = onOpenChange;
  useEffect(() => () => openChange.current(false), []);

  const pick = (label: string) => {
    onChange(label);
    setOpen(false);
  };

  const showList = open && rows.length > 0 && rect;

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          if (!open) setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => !open && setOpen(true)}
        onBlur={() => {
          setOpen(false);
          onBlur();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return setOpen(true);
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((a) => (rows.length ? (a + step + rows.length) % rows.length : 0));
          } else if (e.key === "Enter" && open && rows[active]) {
            e.preventDefault();
            pick(rows[active]!.label);
          } else if (e.key === "Escape" && open) {
            e.preventDefault();
            setOpen(false);
          }
        }}
        placeholder={sections.length ? "Pick or type a new one" : "Wikis, Maps, Tools..."}
        maxLength={GUIDE_LIMITS.section + 20}
        spellCheck={false}
        autoComplete="off"
        role="combobox"
        aria-expanded={Boolean(showList)}
        aria-controls={listId}
        aria-activedescendant={showList ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        className={cn(FIELD_CLASS, "pr-10", invalid && "outline-[#ff9a8f]/70")}
      />
      {sections.length ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Show sections"
          onMouseDown={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
            setOpen(!open);
          }}
          className="absolute inset-y-0 right-1 flex w-9 items-center justify-center text-stone-500 transition-colors hover:text-stone-200"
        >
          <ChevronDown size={16} strokeWidth={2.5} className={cn("transition-transform duration-200", open && "rotate-180")} />
        </button>
      ) : null}
      {showList
        ? createPortal(
            <div
              id={listId}
              role="listbox"
              aria-label="Sections"
              onMouseDown={(e) => e.preventDefault()}
              style={{ left: rect.left, top: rect.bottom + 6, width: rect.width }}
              className={cn(
                "fixed rounded-[14px] bg-[color:var(--rf-surface)] p-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.5)]",
                OVERLAY_Z_CLASS.menus,
              )}
            >
              {rows.map((r, i) => {
                const selected = r.kind === "pick" && r.label.toLowerCase() === q;
                return (
                  <div
                    key={`${r.kind}-${r.label}`}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(r.label)}
                    className={cn(
                      "flex h-9 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 text-[13px] font-semibold transition-colors duration-100",
                      i === active ? "bg-[color:var(--rf-field-hover)] text-stone-50" : "text-stone-300",
                    )}
                  >
                    {r.kind === "new" ? (
                      <>
                        <Plus size={14} strokeWidth={2.5} className="shrink-0 text-[color:var(--accent)]" />
                        <span className="min-w-0 truncate">
                          New section <span className="text-stone-50">{r.label}</span>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="min-w-0 flex-1 truncate">{r.label}</span>
                        {selected ? <Check size={14} strokeWidth={3} className="shrink-0 text-[color:var(--accent)]" /> : null}
                      </>
                    )}
                  </div>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
