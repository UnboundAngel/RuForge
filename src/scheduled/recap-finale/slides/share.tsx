import { useEffect, useRef, useState } from "react";
import { isLinuxPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { saveSummaryPng } from "../saveSummaryPng";
import { cardContext, cardLayout, drawSheet, drawWords, loadGrain, type CardLayout } from "../share/card";
import { cardSpots, drawPoster, wallSpots } from "../share/poster";
import type { SlideMaker } from "./slide";

const PLACE = "left-[360px] top-[53px] h-[694px] w-[560px] rotate-[-2deg]";

/** Sheet, flying covers, type: the saved picture stacks the same three. */
function Card({ layout }: { layout: CardLayout }) {
  const sheet = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawWords(cardContext(words.current!), layout);
    void loadGrain().then((grain) => sheet.current && drawSheet(cardContext(sheet.current), grain));
  }, [layout]);
  return (
    <>
      <canvas ref={sheet} className={`rp-txt rp-slap z-[3] shadow-[0_18px_50px_rgb(10_6_4/0.5)] [--d:.1s] ${PLACE}`} />
      <canvas ref={words} className={`rp-txt ${PLACE}`} />
    </>
  );
}

const toPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("No image"))), "image/png"));

const fileOf = (blob: Blob, year: number) => new File([blob], `RuForge-${year}-recap.png`, { type: "image/png" });

const canCopy = () => typeof ClipboardItem !== "undefined" && Boolean(navigator.clipboard?.write);
const canShare = () => !isLinuxPlatform() && Boolean(navigator.canShare?.({ files: [fileOf(new Blob(), 0)] }));

function ShareButtons({ poster, year }: { poster: () => Promise<HTMLCanvasElement>; year: number }) {
  const [busy, setBusy] = useState(false);

  /** `act` resolves with what to tell the user, or null when they backed out. */
  const run = (act: () => Promise<string | null>, failure: string) => async () => {
    const { notify } = useRuforgeStore.getState();
    setBusy(true);
    try {
      const done = await act();
      if (done) notify(done);
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") notify(failure, "error");
    } finally {
      setBusy(false);
    }
  };

  const save = run(async () => {
    const path = await saveSummaryPng(await poster(), year);
    return path && `Image saved to ${path}`;
  }, "Could not save the image");
  const copy = run(async () => {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": poster().then(toPng) })]);
    return "Image copied";
  }, "Could not copy the image");
  const send = run(async () => {
    await navigator.share({ files: [fileOf(await toPng(await poster()), year)] });
    return null;
  }, "Could not share the image");

  return (
    <div className="pointer-events-auto flex w-[236px] flex-wrap gap-[10px] font-[family-name:var(--font-display)] text-[20px] font-extrabold">
      <button type="button" disabled={busy} onClick={() => void save()} className="rp-button w-full rounded-[12px] bg-[var(--paper)] py-[17px] text-[var(--ink)]">
        Save image
      </button>
      {canCopy() && (
        <button type="button" disabled={busy} onClick={() => void copy()} className="rp-button flex-1 rounded-full bg-[var(--ink)] py-[13px] text-[var(--paper)]">
          Copy
        </button>
      )}
      {canShare() && (
        <button type="button" disabled={busy} onClick={() => void send()} className="rp-button flex-1 rounded-full bg-[var(--ink)] py-[13px] text-[var(--paper)]">
          Share
        </button>
      )}
    </div>
  );
}

export const share: SlideMaker = ({ data, cast, view, bare }) => {
  const layout = cardLayout(data, cast);
  return {
    ground: "red",
    shade: !bare,
    spots: bare ? new Map() : new Map([...wallSpots(layout, view), ...cardSpots(layout)]),
    body: (
      <>
        <Card layout={layout} />
        <div className="rp-txt bottom-[44px] right-[48px] normal-case [--d:1.1s]">
          <ShareButtons poster={() => drawPoster(layout, cast, view)} year={data.year} />
        </div>
      </>
    ),
  };
};
