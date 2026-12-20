import { useCallback, useEffect, useRef, useState, type MouseEvent, type TouchEvent } from "react";
import { AnimatePresence, m, type MotionStyle } from "motion/react";
import { Art } from "./Cards";
import { FADE_IN, FADE_OUT, PRESS_SPRING, pageTransition } from "../motion";
import { ChevronDown, ChevronLeft, ChevronRight, Unlock } from "./icons";
import { ART_SLIDE, hiddenStyle } from "./playerMotion";
import { useSeenOnce } from "./useSeenOnce";
import { getClock } from "../playbackClock";
import { readSettings, writeSettings } from "../settings";
import { ListenBody } from "./player/ListenBody";
import { MiniGhost } from "./player/MiniGhost";
import { stop } from "./player/stop";
import type { PlayerSheetProps } from "./player/types";
import { useSheetMotion } from "./player/useSheetMotion";
import { VideoChrome } from "./player/VideoChrome";
import { VideoMenu, type SettingsPage } from "./player/VideoMenu";
import { WatchPanel } from "./player/WatchPanel";

const CHROME_HIDE_MS = 3000;

const DOUBLE_TAP_MS = 300;
/** Taps on the same side inside this window keep adding to the running skip total. */
const FS_SWIPE_PX = 70;
const LAYOUT_SETTLE_MS = 450;
const SEEK_CHAIN_MS = 700;
const AUTOPLAY_LABEL_MS = 1600;
const LOCK_HINT_MS = 2500;
const SEEK_STEP = 10;

type SeekRipple = { side: number; total: number; pulse: number };

export function PlayerSheet(props: PlayerSheetProps) {
  const {
    open, item, kind, context, direction, videoRef, originRef, videoProps, paused, buffering, duration, loop, shuffle, speed,
    speeds, sbEnabled, sbSegments, spriteCount, activeSbSegment, hasPrev, hasNext, upNext, error,
    onClose, onTogglePlay, onPrev, onNext, onSeek, onLoop, onShuffle, onSpeed, onSbEnabled,
    onSkipSegment, onOpenQueue, onPlayQueued,
  } = props;
  const video = kind === "video";
  const [chrome, setChrome] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);

  const [fullscreen, setFullscreen] = useState(false);
  const [autoplay, setAutoplay] = useState(() => readSettings().autoplay);
  const [autoplayLabel, setAutoplayLabel] = useState(false);
  const [menu, setMenu] = useState<SettingsPage | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockHint, setLockHint] = useState(false);
  const mediaBoxRef = useRef<HTMLDivElement>(null);
  const lastTap = useRef<{ t: number; side: number } | null>(null);
  const tapTimer = useRef<number | undefined>(undefined);
  const suppressTap = useRef(0);
  const [ripple, setRipple] = useState<SeekRipple | null>(null);
  const chain = useRef<{ side: number; total: number; at: number } | null>(null);
  const rippleTimer = useRef<number | undefined>(undefined);
  const labelTimer = useRef<number | undefined>(undefined);
  const lockTimer = useRef<number | undefined>(undefined);

  const motion = useSheetMotion({ open, video, fullscreen, originRef, onClose });
  const { progress, y } = motion;

  useEffect(() => () => {
    window.clearTimeout(tapTimer.current);
    window.clearTimeout(rippleTimer.current);
    window.clearTimeout(labelTimer.current);
    window.clearTimeout(lockTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!video || !chrome || paused || scrubbing || menu) return;
    const id = window.setTimeout(() => setChrome(false), CHROME_HIDE_MS);
    return () => window.clearTimeout(id);
  }, [video, chrome, paused, scrubbing, menu]);

  useEffect(() => {
    if (open) setChrome(true);
  }, [open, item?.id]);

  const seekBy = (side: number) => {
    const now = performance.now();
    const from = videoRef.current?.currentTime ?? getClock();
    onSeek(Math.max(0, Math.min(duration || Infinity, from + side * SEEK_STEP)));
    const run = chain.current && chain.current.side === side && now - chain.current.at < SEEK_CHAIN_MS ? chain.current : null;
    const total = (run?.total ?? 0) + SEEK_STEP;
    chain.current = { side, total, at: now };
    setRipple((r) => ({ side, total, pulse: (r?.side === side ? r.pulse : 0) + 1 }));
    window.clearTimeout(rippleTimer.current);
    rippleTimer.current = window.setTimeout(() => {
      chain.current = null;
      setRipple(null);
    }, SEEK_CHAIN_MS);
  };

  const onPictureTap = (e: MouseEvent<HTMLDivElement>) => {
    if (locked) {
      setLockHint(true);
      window.clearTimeout(lockTimer.current);
      lockTimer.current = window.setTimeout(() => setLockHint(false), LOCK_HINT_MS);
      return;
    }
    if (menu || performance.now() - suppressTap.current < 400) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - rect.left) / rect.width;
    const side = rel < 0.35 ? -1 : rel > 0.65 ? 1 : 0;
    const now = performance.now();
    const prev = lastTap.current;
    window.clearTimeout(tapTimer.current);
    lastTap.current = { t: now, side };
    const chaining = side !== 0 && chain.current?.side === side && now - chain.current.at < SEEK_CHAIN_MS;
    if (chaining || (side !== 0 && prev && prev.side === side && now - prev.t < DOUBLE_TAP_MS)) {
      seekBy(side);
      return;
    }
    tapTimer.current = window.setTimeout(() => setChrome((c) => !c), side === 0 ? 0 : DOUBLE_TAP_MS - 60);
  };

  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onFsTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    swipe.current = fullscreen && t && e.touches.length === 1 && !(e.target as Element).closest("[role='slider']") ? { x: t.clientX, y: t.clientY } : null;
  };
  const onFsTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const from = swipe.current;
    swipe.current = null;
    const t = e.changedTouches[0];
    if (!from || !t || locked) return;
    const dy = t.clientY - from.y;
    if (dy > FS_SWIPE_PX && Math.abs(t.clientX - from.x) < dy * 0.6) {
      suppressTap.current = performance.now();
      setFullscreen(false);
    }
  };

  // Rotating reflows the controls under a resting finger; taps right after are ghosts.
  const settleAt = useRef(0);
  useEffect(() => {
    const bump = () => { settleAt.current = performance.now(); };
    window.addEventListener("resize", bump);
    window.addEventListener("orientationchange", bump);
    return () => {
      window.removeEventListener("resize", bump);
      window.removeEventListener("orientationchange", bump);
    };
  }, []);
  const steady = () => performance.now() - settleAt.current > LAYOUT_SETTLE_MS;

  const toggleAutoplay = () => {
    const next = !autoplay;
    setAutoplay(next);
    writeSettings({ ...readSettings(), autoplay: next });
    setAutoplayLabel(true);
    window.clearTimeout(labelTimer.current);
    labelTimer.current = window.setTimeout(() => setAutoplayLabel(false), AUTOPLAY_LABEL_MS);
  };

  const lockScreen = () => {
    setMenu(null);
    setLocked(true);
    setChrome(false);
  };
  const unlockScreen = () => {
    setLocked(false);
    setLockHint(false);
    setChrome(true);
  };

  // The picture fills the viewport in whatever orientation the phone is held; it never turns itself.
  // Browsers that allow it also hide their own bars.
  const toggleFullscreen = () => {
    const next = !fullscreen;
    setFullscreen(next);
    if (!next) return;
    setChrome(true);
    void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
  };

  useEffect(() => {
    if (!fullscreen) return;
    const onChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [fullscreen]);

  useEffect(() => {
    if (open) return;
    setFullscreen(false);
    setMenu(null);
    setLocked(false);
  }, [open]);

  const onScrubbing = useCallback((active: boolean) => {
    setScrubbing(active);
    if (active) setChrome(true);
  }, []);

  const infoSeen = useSeenOnce(item?.id ?? null);

  return (
    <m.div
      ref={motion.sheetRef}
      className={fullscreen ? "ph-player ph-player--fs" : "ph-player"}
      data-mode={video ? "videos" : "music"}
      data-layout={video ? "watch" : "listen"}
      data-settled={motion.settled && open ? "" : undefined}
      inert={!open}
      style={(video ? { y, clipPath: motion.clip, opacity: motion.fade, "--p": progress } : { y: motion.slide, clipPath: motion.clip, opacity: motion.fade }) as MotionStyle}
      onPanStart={motion.onPanStart}
      onPan={motion.onPan}
      onPanEnd={motion.onPanEnd}
      aria-hidden={!open}
      role="dialog"
      aria-label={video ? "Now watching" : "Now playing"}
      onPointerDown={motion.onGrabDown}
    >
      {video ? null : (
        <div className="ph-player-top">
          <button type="button" className="ph-icon-btn" onClick={onClose} aria-label="Close player">
            <ChevronDown size={28} strokeWidth={2.25} />
          </button>
          <div className="ph-player-context">
            <span className="ph-player-context-name">{context}</span>
          </div>
          <span className="ph-icon-btn" aria-hidden />
        </div>
      )}

      {item && video ? <MiniGhost item={item} paused={paused} box={motion.ghostBox} bg={motion.ghostBg} text={motion.ghostText} /> : null}

      <m.div
        ref={motion.stageRef}
        className="ph-player-stage"
        style={video ? { x: motion.stageX, y: motion.stageY, scale: motion.stageScale, transformOrigin: "0 0" } : undefined}
      >
        <div
          ref={mediaBoxRef}
          className={`ph-player-media${video ? " ph-player-media--video" : ""}${fullscreen ? " ph-fs" : ""}`}
          onClick={video ? onPictureTap : undefined}
          onTouchStart={video ? onFsTouchStart : undefined}
          onTouchEnd={video ? onFsTouchEnd : undefined}
        >
          <video ref={videoRef} className="ph-player-video" playsInline preload="metadata" {...videoProps} />
          {video ? (
            <VideoChrome
              item={item}
              shown={chrome && !locked}
              scrubbing={scrubbing}
              fullscreen={fullscreen}
              autoplay={autoplay}
              autoplayLabel={autoplayLabel}
              menuOpen={menu !== null}
              paused={paused}
              buffering={buffering}
              duration={duration}
              hasPrev={hasPrev}
              hasNext={hasNext}
              spriteCount={spriteCount}
              sbSegments={sbEnabled ? sbSegments : []}
              steady={steady}
              onClose={onClose}
              onToggleAutoplay={toggleAutoplay}
              onOpenQueue={onOpenQueue}
              onMenu={setMenu}
              onPrev={onPrev}
              onNext={onNext}
              onTogglePlay={onTogglePlay}
              onToggleFullscreen={toggleFullscreen}
              onSeek={onSeek}
              onScrubbing={onScrubbing}
            />
          ) : null}
          <AnimatePresence>
            {video && ripple ? (
              <m.span
                key={ripple.side}
                className={`ph-vtap ph-vtap--${ripple.side < 0 ? "l" : "r"}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: FADE_OUT }}
                transition={FADE_IN}
                aria-hidden
              >
                <m.span
                  key={ripple.pulse}
                  className="ph-vtap-chev"
                  initial={{ scale: 0.8 }}
                  animate={{ scale: 1 + Math.min(ripple.total / SEEK_STEP - 1, 5) * 0.16 }}
                  transition={PRESS_SPRING}
                >
                  {ripple.side < 0 ? <ChevronLeft size={26} strokeWidth={2.5} /> : <ChevronRight size={26} strokeWidth={2.5} />}
                </m.span>
                <span>{ripple.side < 0 ? "-" : "+"}{ripple.total}</span>
              </m.span>
            ) : null}
          </AnimatePresence>
          <AnimatePresence initial={false} custom={direction}>
            {item ? (
              <m.div
                key={item.id}
                className="ph-player-art-slide"
                style={hiddenStyle(video)}
                custom={direction}
                variants={ART_SLIDE}
                initial="enter"
                animate="center"
                exit="exit"
                transition={pageTransition}
              >
                <Art item={item} className="ph-fill-art" iconSize={64} size={1024} />
              </m.div>
            ) : null}
          </AnimatePresence>
          {activeSbSegment && sbEnabled ? (
            <button type="button" className="ph-skip" onClick={(e) => { stop(e); onSkipSegment(); }}>
              Skip sponsor
            </button>
          ) : null}
          {video && locked ? (
            <button
              type="button"
              className={`ph-vlock${lockHint ? " ph-vlock--on" : ""}`}
              onClick={(e) => { stop(e); unlockScreen(); }}
              aria-label="Unlock screen"
              tabIndex={lockHint ? 0 : -1}
            >
              <Unlock size={20} strokeWidth={2.25} />
              <span>Unlock</span>
            </button>
          ) : null}
          <VideoMenu
            menu={video ? menu : null}
            speed={speed}
            speeds={speeds}
            loop={loop}
            sbEnabled={sbEnabled}
            hasSegments={sbSegments.length > 0}
            onMenu={setMenu}
            onSpeed={onSpeed}
            onLoop={onLoop}
            onSbEnabled={onSbEnabled}
            onLock={lockScreen}
          />
        </div>
      </m.div>

      {video ? (
        <WatchPanel
          item={item}
          infoSeen={infoSeen}
          context={context}
          error={error}
          speed={speed}
          speeds={speeds}
          loop={loop}
          sbEnabled={sbEnabled}
          sbSegments={sbSegments}
          upNext={upNext}
          onSpeed={onSpeed}
          onLoop={onLoop}
          onSbEnabled={onSbEnabled}
          onPlayQueued={onPlayQueued}
        />
      ) : (
        <ListenBody
          item={item}
          infoSeen={infoSeen}
          direction={direction}
          error={error}
          paused={paused}
          buffering={buffering}
          duration={duration}
          loop={loop}
          shuffle={shuffle}
          speed={speed}
          speeds={speeds}
          sbEnabled={sbEnabled}
          sbSegments={sbSegments}
          hasPrev={hasPrev}
          hasNext={hasNext}
          onTogglePlay={onTogglePlay}
          onPrev={onPrev}
          onNext={onNext}
          onSeek={onSeek}
          onLoop={onLoop}
          onShuffle={onShuffle}
          onSpeed={onSpeed}
          onSbEnabled={onSbEnabled}
          onOpenQueue={onOpenQueue}
        />
      )}
    </m.div>
  );
}
