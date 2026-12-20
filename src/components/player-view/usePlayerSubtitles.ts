import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  fetchSubtitleTracks,
  revokeSubtitleBlobSrcs,
  subtitleTracksWithBlobSrc,
  syncVideoTextTrackModes,
  type SubtitleTrack,
} from "../../localVideoSubtitles";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { useSubtitleCueOverlay } from "../../useSubtitleCueOverlay";
import { copyTranscriptForFile, type TranscriptVariant } from "../../copyTranscript";
import type { PlayerCore, ShowCenterFeedback } from "./types";

export function usePlayerSubtitles(
  { file, audioOnly, mediaRef }: PlayerCore,
  refs: { scrubberRef: RefObject<HTMLDivElement | null>; containerRef: RefObject<HTMLDivElement | null> },
  onSubtitleToggle: ((enabled: boolean) => void) | undefined,
  showCenterFeedback: ShowCenterFeedback,
) {
  const subtitlePreferredLang = useRuforgeStore((s) =>
    typeof s.settings.subtitlePreferredLang === "string" ? s.settings.subtitlePreferredLang : null,
  );
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const subtitleBlobTracksRef = useRef<SubtitleTrack[]>([]);
  const subtitleRawTracksRef = useRef<SubtitleTrack[]>([]);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState("");
  const [isSubtitlesEnabled, setIsSubtitlesEnabled] = useState(false);
  const subtitleOverlayTextRef = useRef<HTMLDivElement>(null);
  const subtitleDragRowRef = useRef<HTMLDivElement>(null);

  const subtitlePreferredLangRef = useRef(subtitlePreferredLang);
  subtitlePreferredLangRef.current = subtitlePreferredLang;

  useEffect(() => {
    if (audioOnly) {
      revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
      subtitleBlobTracksRef.current = [];
      subtitleRawTracksRef.current = [];
      setSubtitleTracks([]);
      setIsSubtitlesEnabled(false);
      setSelectedSubtitleLang("");
      return;
    }
    revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
    subtitleBlobTracksRef.current = [];
    subtitleRawTracksRef.current = [];
    let cancelled = false;
    fetchSubtitleTracks(file.path)
      .then((raw) => { subtitleRawTracksRef.current = raw; return subtitleTracksWithBlobSrc(raw); })
      .then((tracks) => {
        if (cancelled) {
          revokeSubtitleBlobSrcs(tracks);
          return;
        }
        subtitleBlobTracksRef.current = tracks;
        setSubtitleTracks(tracks);
        const pref = subtitlePreferredLangRef.current?.trim() || null;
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
  }, [file.path, audioOnly]);

  useEffect(() => {
    if (audioOnly) return;
    const v = mediaRef.current as HTMLVideoElement | null;
    if (!v) return;
    const apply = () => syncVideoTextTrackModes(v, isSubtitlesEnabled, selectedSubtitleLang);
    apply();
    const id = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(id);
  }, [audioOnly, file.path, isSubtitlesEnabled, selectedSubtitleLang, subtitleTracks, mediaRef]);

  useSubtitleCueOverlay({
    videoRef: mediaRef as React.RefObject<HTMLVideoElement | null>,
    textElRef: subtitleOverlayTextRef,
    dragRowRef: subtitleDragRowRef,
    layoutLimitRef: refs.scrubberRef,
    layoutContainerRef: refs.containerRef,
    inactive: audioOnly,
    captionsEnabled: isSubtitlesEnabled,
    selectedLang: selectedSubtitleLang,
    filePath: file.path,
    subtitleTracks,
  });

  /** Null turns subtitles off; a language turns them on in it and remembers it for next time. */
  const pickSubtitle = useCallback((lang: string | null) => {
    setIsSubtitlesEnabled(lang != null);
    onSubtitleToggle?.(lang != null);
    if (lang == null) return;
    setSelectedSubtitleLang(lang);
    void updateSetting("subtitlePreferredLang", lang);
  }, [onSubtitleToggle, updateSetting]);

  const toggleSubtitles = useCallback(() => {
    if (subtitleTracks.length === 0) {
      showCenterFeedback({ kind: "cc-unavailable" });
      return;
    }
    if (isSubtitlesEnabled) {
      pickSubtitle(null);
      showCenterFeedback({ kind: "cc", enabled: false });
      return;
    }
    const track =
      subtitleTracks.find((t) => t.lang === selectedSubtitleLang) ?? subtitleTracks[0];
    if (!track) return;
    pickSubtitle(track.lang);
    showCenterFeedback({ kind: "cc", enabled: true });
  }, [subtitleTracks, isSubtitlesEnabled, selectedSubtitleLang, pickSubtitle, showCenterFeedback]);

  const copyTranscript = (variant: TranscriptVariant) => {
    const trackPath = subtitleRawTracksRef.current.find((t) => t.lang === selectedSubtitleLang)?.src;
    void copyTranscriptForFile(file, variant, trackPath ?? file.subtitlePath ?? undefined);
  };

  return {
    subtitleTracks,
    selectedSubtitleLang,
    isSubtitlesEnabled,
    subtitleOverlayTextRef,
    subtitleDragRowRef,
    pickSubtitle,
    toggleSubtitles,
    copyTranscript,
  };
}
