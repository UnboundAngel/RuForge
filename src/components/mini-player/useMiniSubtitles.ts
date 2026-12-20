import { useState, useEffect, useRef, useCallback } from "react";
import { isAudioOnlyPath } from "@/mediaKind";
import {
  fetchSubtitleTracks,
  readSubtitlePreferredLang,
  revokeSubtitleBlobSrcs,
  subtitleTracksWithBlobSrc,
  syncVideoTextTrackModes,
  type SubtitleTrack,
} from "@/localVideoSubtitles";
import { useSubtitleCueOverlay } from "@/useSubtitleCueOverlay";
import type { usePlayerCenterFeedback } from "@/components/player/usePlayerCenterFeedback";
import type { MediaFile } from "@/types";

export function useMiniSubtitles({
  playingFile,
  mediaRef,
  videoSurfaceRef,
  isSmallMode,
  showCenterFeedback,
}: {
  playingFile: MediaFile | null;
  mediaRef: React.RefObject<HTMLMediaElement | null>;
  videoSurfaceRef: React.RefObject<HTMLDivElement | null>;
  isSmallMode: boolean;
  showCenterFeedback: ReturnType<typeof usePlayerCenterFeedback>["showFeedback"];
}) {
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const subtitleBlobTracksRef = useRef<SubtitleTrack[]>([]);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState("");
  const [isSubtitlesEnabled, setIsSubtitlesEnabled] = useState(false);
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const subtitleOverlayTextRef = useRef<HTMLDivElement>(null);
  const subtitleDragRowRef = useRef<HTMLDivElement>(null);
  /** Top of expanded-mode scrub strip — captions avoid overlapping higher-z controls. */
  const subtitleLayoutLimitRef = useRef<HTMLDivElement>(null);

  const hasPlayingFile = Boolean(playingFile);
  const playingPath = playingFile?.path ?? "";

  useEffect(() => {
    setShowSubtitleMenu(false);
    const audioOnly = hasPlayingFile && isAudioOnlyPath(playingPath);
    if (!hasPlayingFile || audioOnly) {
      revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
      subtitleBlobTracksRef.current = [];
      setSubtitleTracks([]);
      setIsSubtitlesEnabled(false);
      setSelectedSubtitleLang("");
      return;
    }
    revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
    subtitleBlobTracksRef.current = [];
    let cancelled = false;
    fetchSubtitleTracks(playingPath)
      .then((raw) => subtitleTracksWithBlobSrc(raw))
      .then((tracks) => {
        if (cancelled) {
          revokeSubtitleBlobSrcs(tracks);
          return;
        }
        subtitleBlobTracksRef.current = tracks;
        setSubtitleTracks(tracks);
        const pref = readSubtitlePreferredLang()?.trim() || null;
        const found = pref
          ? (tracks.find((t) => t.lang === pref) ?? tracks.find((t) => t.lang === `${pref}-orig`))
          : undefined;
        if (pref && found) {
          setSelectedSubtitleLang(found.lang);
          setIsSubtitlesEnabled(true);
        } else {
          setIsSubtitlesEnabled(false);
          setSelectedSubtitleLang(tracks[0]?.lang ?? "");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSubtitleTracks([]);
          setIsSubtitlesEnabled(false);
          setSelectedSubtitleLang("");
        }
      });
    return () => {
      cancelled = true;
      revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
      subtitleBlobTracksRef.current = [];
    };
  }, [hasPlayingFile, playingPath, setShowSubtitleMenu]);

  useEffect(() => {
    const audioOnly = hasPlayingFile && isAudioOnlyPath(playingPath);
    if (!hasPlayingFile || audioOnly) return;
    const v = mediaRef.current as HTMLVideoElement | null;
    if (!v || v.tagName !== "VIDEO") return;
    const apply = () => syncVideoTextTrackModes(v, isSubtitlesEnabled, selectedSubtitleLang);
    apply();
    const id = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(id);
  }, [hasPlayingFile, playingPath, mediaRef, isSubtitlesEnabled, selectedSubtitleLang, subtitleTracks, isSmallMode]);

  useSubtitleCueOverlay({
    videoRef: mediaRef as React.RefObject<HTMLVideoElement | null>,
    textElRef: subtitleOverlayTextRef,
    dragRowRef: subtitleDragRowRef,
    layoutLimitRef: subtitleLayoutLimitRef,
    layoutContainerRef: videoSurfaceRef,
    inactive: isSmallMode || !playingFile || Boolean(playingFile && isAudioOnlyPath(playingFile.path)),
    captionsEnabled: isSubtitlesEnabled,
    selectedLang: selectedSubtitleLang,
    filePath: playingFile?.path ?? "",
    subtitleTracks,
  });

  const toggleSubtitles = useCallback(() => {
    if (subtitleTracks.length === 0) {
      showCenterFeedback({ kind: "cc-unavailable" });
      return;
    }
    if (isSubtitlesEnabled) {
      setIsSubtitlesEnabled(false);
      showCenterFeedback({ kind: "cc", enabled: false });
      return;
    }
    const track =
      subtitleTracks.find((t) => t.lang === selectedSubtitleLang) ?? subtitleTracks[0];
    if (!track) return;
    setSelectedSubtitleLang(track.lang);
    setIsSubtitlesEnabled(true);
    showCenterFeedback({ kind: "cc", enabled: true });
  }, [subtitleTracks, isSubtitlesEnabled, selectedSubtitleLang, showCenterFeedback]);

  return {
    subtitleTracks,
    selectedSubtitleLang,
    setSelectedSubtitleLang,
    isSubtitlesEnabled,
    setIsSubtitlesEnabled,
    showSubtitleMenu,
    setShowSubtitleMenu,
    subtitleOverlayTextRef,
    subtitleDragRowRef,
    subtitleLayoutLimitRef,
    toggleSubtitles,
  };
}
