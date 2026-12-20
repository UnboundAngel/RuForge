import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type LyricsVariant = "fullscreen" | "rail";

type LookupCtaPhase = "idle" | "looking" | "miss";

export function EmptyLyrics({
  artist,
  title,
  mediaPath,
  refetching,
  onLookup,
  variant,
}: {
  artist: string;
  title: string;
  mediaPath: string;
  refetching: boolean;
  onLookup: (artist: string, title: string) => void;
  variant: LyricsVariant;
}) {
  const rail = variant === "rail";
  const [queryArtist, setQueryArtist] = useState(artist);
  const [queryTitle, setQueryTitle] = useState(title);
  const [ctaPhase, setCtaPhase] = useState<LookupCtaPhase>("idle");
  const wasRefetchingRef = useRef(false);
  const missTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQueryArtist(artist);
    setQueryTitle(title);
    setCtaPhase("idle");
    if (missTimerRef.current) {
      clearTimeout(missTimerRef.current);
      missTimerRef.current = null;
    }
  }, [artist, title, mediaPath]);

  useEffect(() => {
    if (refetching) {
      if (missTimerRef.current) {
        clearTimeout(missTimerRef.current);
        missTimerRef.current = null;
      }
      setCtaPhase("looking");
      wasRefetchingRef.current = true;
      return;
    }
    if (wasRefetchingRef.current) {
      wasRefetchingRef.current = false;
      setCtaPhase("miss");
      missTimerRef.current = setTimeout(() => {
        missTimerRef.current = null;
        setCtaPhase("idle");
      }, 3000);
    }
  }, [refetching]);

  useEffect(() => {
    return () => {
      if (missTimerRef.current) clearTimeout(missTimerRef.current);
    };
  }, []);

  const fieldsReady =
    queryArtist.trim().length > 0 && queryTitle.trim().length > 0;
  const canLookup = fieldsReady && ctaPhase === "idle" && !refetching;

  const ctaLabel =
    ctaPhase === "looking"
      ? "Looking up"
      : ctaPhase === "miss"
        ? "No lyrics found"
        : "Look up lyrics";

  return (
    <div
      className={cn(
        rail
          ? "flex w-full flex-col items-stretch gap-2 py-1"
          : "absolute inset-0 flex items-center justify-center px-8",
      )}
    >
      <div
        className={cn(
          "flex w-full flex-col gap-3",
          rail ? "items-stretch text-left" : "mx-auto max-w-md items-center text-center",
        )}
      >
        <p
          className={cn(
            "font-semibold tracking-tight",
            rail ? "text-[15px]" : "text-[clamp(1.15rem,2vw,1.5rem)]",
          )}
          style={{ color: "var(--music-text-secondary)" }}
        >
          No lyrics found
        </p>
        <p
          className={cn("leading-relaxed", rail ? "text-[12px]" : "mt-1 max-w-md text-[13px]")}
          style={{ color: "var(--music-text-muted)" }}
        >
          Most tracks won&apos;t have a match. Edit the fields if the title or artist is off, then
          look it up.
        </p>
        <div className={cn("flex w-full flex-col gap-2 text-left", !rail && "mt-3")}>
          <label className="flex flex-col gap-1">
            <span
              className="text-[10px] font-medium uppercase tracking-[0.12em]"
              style={{ color: "var(--music-text-muted)" }}
            >
              Artist
            </span>
            <input
              type="text"
              value={queryArtist}
              onChange={(e) => setQueryArtist(e.target.value)}
              disabled={refetching || ctaPhase === "looking"}
              className={cn(
                "w-full rounded-xl border outline-none transition-[border-color,background-color] disabled:opacity-50",
                rail ? "px-2.5 py-2 text-[12px]" : "px-3 py-2.5 text-[13px]",
              )}
              style={{
                color: "var(--music-text-primary)",
                background: "var(--music-surface-raised)",
                borderColor: "var(--music-border)",
              }}
              placeholder="Artist"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span
              className="text-[10px] font-medium uppercase tracking-[0.12em]"
              style={{ color: "var(--music-text-muted)" }}
            >
              Title
            </span>
            <input
              type="text"
              value={queryTitle}
              onChange={(e) => setQueryTitle(e.target.value)}
              disabled={refetching || ctaPhase === "looking"}
              className={cn(
                "w-full rounded-xl border outline-none transition-[border-color,background-color] disabled:opacity-50",
                rail ? "px-2.5 py-2 text-[12px]" : "px-3 py-2.5 text-[13px]",
              )}
              style={{
                color: "var(--music-text-primary)",
                background: "var(--music-surface-raised)",
                borderColor: "var(--music-border)",
              }}
              placeholder="Title"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (e.key === "Enter" && canLookup) {
                  e.preventDefault();
                  onLookup(queryArtist.trim(), queryTitle.trim());
                }
              }}
            />
          </label>
        </div>
        <button
          type="button"
          disabled={!canLookup}
          onClick={() => onLookup(queryArtist.trim(), queryTitle.trim())}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl text-[12px] font-semibold",
            "transition-[opacity,transform,filter] duration-200 ease-out",
            rail ? "mt-1 self-start px-3 py-2" : "mt-3 px-4 py-2.5",
            canLookup && "hover:brightness-110 hover:scale-[1.02] active:scale-[0.97]",
            !canLookup && "opacity-45 cursor-not-allowed",
          )}
          style={{
            color: "var(--music-accent)",
            background: "#000000",
            border: "2px solid var(--music-accent)",
          }}
        >
          <span>{ctaLabel}</span>
          {ctaPhase === "idle" ? (
            <ArrowUpRight size={14} strokeWidth={2} aria-hidden />
          ) : null}
        </button>
      </div>
    </div>
  );
}
