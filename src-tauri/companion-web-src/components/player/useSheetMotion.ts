import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { animate, useMotionValue, useTransform, type AnimationPlaybackControls, type PanInfo } from "motion/react";
import { DUR, FADE_OUT, SHEET_DURATION, SHEET_TRANSITION, shouldDismiss } from "../../motion";
import { cardClip, toCardBox, type CardBox } from "../sheetCard";
import { followSheet } from "../sheetFollowers";

const MINI_THUMB_H = 40;
const MINI_PAD = 12;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Where the picture lands inside the mini card, relative to its resting spot. */
type ThumbTarget = { x: number; y: number; scale: number };

type Options = {
  open: boolean;
  video: boolean;
  fullscreen: boolean;
  originRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
};

export function useSheetMotion({ open, video, fullscreen, originRef, onClose }: Options) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // Rounded only while the sheet travels; at rest it is the screen.
  const [settled, setSettled] = useState(true);
  // 0 = full screen, 1 = collapsed into the mini player card. Drag, open and close all move this one value.
  const progress = useMotionValue(open ? 0 : 1);
  // Only used when there is no mini card to collapse into.
  const y = useMotionValue(0);
  const cardBox = useRef<CardBox | null>(null);
  const slide = useTransform(progress, (v) => (cardBox.current ? cardBox.current.top * v : 0));
  const clip = useTransform(progress, (v) => cardClip(video ? cardBox.current : null, v));
  const fade = useMotionValue(open ? 1 : 0);
  // The mini bar's own parts ride inside the sheet and arrive as it shrinks, so nothing pops in at the end.
  const ghostBox = { top: useMotionValue(0), left: useMotionValue(0), width: useMotionValue(0), height: useMotionValue(0) };
  const ghostBg = useTransform(progress, (v) => clamp01((v - 0.15) / 0.6));
  const ghostText = useTransform(progress, (v) => clamp01((v - 0.45) / 0.45));
  const mounted = useRef(false);
  const grabbed = useRef(false);
  const panning = useRef(false);
  const settle = useRef<AnimationPlaybackControls | null>(null);
  const thumb = useRef<ThumbTarget | null>(null);
  const stageX = useTransform(progress, (v) => (thumb.current ? thumb.current.x * v : 0));
  const stageY = useTransform(progress, (v) => (thumb.current ? thumb.current.y * v : 0));
  const stageScale = useTransform(progress, (v) => (thumb.current ? 1 + (thumb.current.scale - 1) * v : 1));

  const measureCard = useCallback(() => {
    const sheet = sheetRef.current;
    if (!video && sheet) {
      // Music slides down whole, like Spotify; progress is the fraction of the screen travelled.
      cardBox.current = { top: sheet.offsetHeight, right: 0, bottom: 0, left: 0 };
      thumb.current = null;
      return cardBox.current;
    }
    const card = originRef.current?.getBoundingClientRect();
    cardBox.current =sheet && card && card.width > 0 ? toCardBox(card, sheet) : null;
    if (card) {
      ghostBox.top.set(card.top);
      ghostBox.left.set(card.left);
      ghostBox.width.set(card.width);
      ghostBox.height.set(card.height);
    }
    const stage = stageRef.current?.getBoundingClientRect();
    if (cardBox.current && card && stage && stage.width > 0) {
      const w = (MINI_THUMB_H * 16) / 9;
      thumb.current = {
        x: card.left + MINI_PAD - stage.left,
        y: card.top + (card.height - MINI_THUMB_H) / 2 - stage.top,
        scale: w / stage.width,
      };
    } else {
      thumb.current = null;
    }
    return cardBox.current;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originRef, video]);

  useEffect(() => followSheet(progress, !video), [progress, video]);
  useEffect(() => {
    const root = document.documentElement;
    if (video) root.removeAttribute("data-sheet-rigid");
    else root.setAttribute("data-sheet-rigid", "");
    return () => root.removeAttribute("data-sheet-rigid");
  }, [video]);

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (!mounted.current) {
      mounted.current = true;
      if (!open) return;
    }
    const box = measureCard();
    setSettled(false);
    settle.current?.stop();
    let runs: AnimationPlaybackControls[];
    if (open) {
      fade.set(1);
      if (box) {
        progress.set(1);
        runs = [animate(progress, 0, SHEET_TRANSITION)];
      } else {
        progress.set(0);
        y.set(sheet.offsetHeight);
        runs = [animate(y, 0, SHEET_TRANSITION)];
      }
    } else if (box) {
      runs = [animate(progress, 1, SHEET_TRANSITION), animate(fade, 0, { ...FADE_OUT, delay: SHEET_DURATION - DUR.fadeOut })];
    } else {
      runs = [animate(y, sheet.offsetHeight, SHEET_TRANSITION), animate(fade, 0, { duration: 0.01, delay: SHEET_DURATION })];
    }
    let live = true;
    void Promise.all(runs).then(() => {
      if (live) setSettled(true);
    });
    return () => {
      live = false;
      for (const r of runs) r.stop();
    };
  }, [open, fade, measureCard, progress, y]);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    if (open) el.removeAttribute("inert");
    else el.setAttribute("inert", "");
  }, [open]);

  const onGrabDown = (e: PointerEvent<HTMLDivElement>) => {
    const t = e.target as Element;
    grabbed.current = !fullscreen && !t.closest("button, [role='slider'], .ph-watch, .ph-speed") && (video || !t.closest("video"));
  };
  const onPanStart = (_: unknown, info: PanInfo) => {
    const box = grabbed.current && Math.abs(info.delta.y) > Math.abs(info.delta.x) ? measureCard() : null;
    panning.current = box !== null;
    if (!panning.current) return;
    settle.current?.stop();
    setSettled(false);
  };
  const onPan = (_: unknown, info: PanInfo) => {
    const box = cardBox.current;
    if (!panning.current || !box) return;
    // The sheet's top edge follows the finger until it reaches the card's top.
    progress.set(Math.min(1, Math.max(0, info.offset.y / Math.max(1, box.top))));
  };
  const onPanEnd = (_: unknown, info: PanInfo) => {
    if (!panning.current) return;
    panning.current = false;
    const v = progress.get();
    if (shouldDismiss(v, info.velocity.y, 1)) {
      onClose();
      return;
    }
    settle.current = animate(progress, 0, {
      ...SHEET_TRANSITION,
      velocity: -info.velocity.y / Math.max(1, cardBox.current?.top ?? 1),
      onComplete: () => setSettled(true),
    });
  };

  return {
    sheetRef,
    stageRef,
    settled,
    progress,
    y,
    slide,
    clip,
    fade,
    ghostBox,
    ghostBg,
    ghostText,
    stageX,
    stageY,
    stageScale,
    onGrabDown,
    onPanStart,
    onPan,
    onPanEnd,
  };
}
