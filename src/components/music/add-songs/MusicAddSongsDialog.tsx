import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MusicMissingCover } from "../MusicMissingCover";
import { bestCoverPath } from "@/mediaKind";
import { localThumbSrc } from "@/lib/localImageSrc";
import { overlayPanelTransition } from "@/lib/overlayMotion";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { cn } from "@/lib/utils";
import type { MediaFile } from "@/types";
import { MusicConfirmItem } from "@/components/ConfirmDialog";
import { MusicModalBtn, SettingsModalShell } from "@/components/settings/SettingsModalShell";
import { trackArtistLabel } from "../musicPlaylists";
import { IncludeToggle } from "../MusicPlaylistImportRow";
import { addTargetTitle } from "./musicAddTarget";
import { COLLECTION_KIND_LABEL, collectionCover, songCount } from "./musicCollectionDrag";
import type { MusicAddRequest } from "./useMusicAddSongs";

/** Add all of a dropped album, artist or playlist, or pick songs from it first. */
export function MusicAddSongsDialog({
  request,
  onClose,
  onAdd,
}: {
  request: MusicAddRequest | null;
  onClose: () => void;
  onAdd: (files: MediaFile[]) => void;
}) {
  // Kept through the exit animation after the request clears.
  const [shown, setShown] = useState(request);
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!request) return;
    setShown(request);
    setChoosing(false);
    setPicked(new Set(request.collection.tracks.filter((t) => !request.already.has(t.path)).map((t) => t.path)));
  }, [request]);

  const fresh = useMemo(
    () => (shown ? shown.collection.tracks.filter((t) => !shown.already.has(t.path)) : []),
    [shown],
  );
  if (!shown) return null;

  const { collection, already, target } = shown;
  const targetTitle = addTargetTitle(target);
  const detail = [
    `${COLLECTION_KIND_LABEL[collection.kind]} · ${songCount(collection.tracks.length)}`,
    already.size > 0 ? `${already.size} already in ${targetTitle}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  const allPicked = picked.size === fresh.length;

  const finish = (files: MediaFile[]) => {
    onAdd(files);
    onClose();
  };

  return (
    <SettingsModalShell
      open={request !== null}
      onClose={onClose}
      onExitComplete={() => setShown(null)}
      titleId="rf-music-add-songs-title"
      title={`Add to ${targetTitle}`}
      eyebrow={null}
      theme="music"
      zIndexClass={OVERLAY_Z_CLASS.confirm}
      maxWidthClass="max-w-md"
      bodyClassName="py-3"
      footerClassName="pt-1"
      footer={
        choosing ? (
          <>
            <MusicModalBtn onClick={() => setChoosing(false)}>Back</MusicModalBtn>
            <MusicModalBtn
              variant="primary"
              disabled={picked.size === 0}
              onClick={() => finish(fresh.filter((t) => picked.has(t.path)))}
            >
              {picked.size === 0 ? "Add songs" : `Add ${songCount(picked.size)}`}
            </MusicModalBtn>
          </>
        ) : (
          <>
            <MusicModalBtn onClick={() => setChoosing(true)}>Choose songs</MusicModalBtn>
            <MusicModalBtn variant="primary" onClick={() => finish(fresh)}>
              {fresh.length === 1 ? "Add 1 song" : `Add all ${fresh.length}`}
            </MusicModalBtn>
          </>
        )
      }
    >
      <MusicConfirmItem item={{ preview: collectionCover(collection), title: collection.title, detail }} />
      <AnimatePresence initial={false}>
        {choosing && (
          <motion.div
            key="choose"
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={overlayPanelTransition}
          >
            <div className="flex items-center justify-between px-2 pb-1 pt-3 text-xs text-white/60">
              <span>{picked.size} selected</span>
              <button
                type="button"
                className="font-semibold text-white/80 hover:text-white"
                onClick={() => setPicked(allPicked ? new Set() : new Set(fresh.map((t) => t.path)))}
              >
                {allPicked ? "Clear" : "Select all"}
              </button>
            </div>
            <div className="flex flex-col">
              {collection.tracks.map((t) => (
                <ChooseRow
                  key={t.path}
                  file={t}
                  added={already.has(t.path) ? targetTitle : null}
                  checked={already.has(t.path) || picked.has(t.path)}
                  onChange={(on) =>
                    setPicked((prev) => {
                      const next = new Set(prev);
                      if (on) next.add(t.path);
                      else next.delete(t.path);
                      return next;
                    })
                  }
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </SettingsModalShell>
  );
}

function ChooseRow({
  file,
  added,
  checked,
  onChange,
}: {
  file: MediaFile;
  /** Title of the target when the song is already in it. */
  added: string | null;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const cover = bestCoverPath(file);
  const title = file.canonicalTitle ?? file.name;
  return (
    <div
      className={cn("flex items-center gap-3 rounded-md px-2 py-1.5", added ? "opacity-50" : "hover:bg-white/[0.06]")}
      onClick={() => !added && onChange(!checked)}
    >
      <span className="h-9 w-9 shrink-0 overflow-hidden rounded bg-white/[0.08]">
        {cover ? (
          <img src={localThumbSrc(cover)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <MusicMissingCover className="h-full w-full" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-white">{title}</span>
        <span className="block truncate text-xs text-white/60">{added ? `Already in ${added}` : trackArtistLabel(file)}</span>
      </span>
      <span onClick={(e) => e.stopPropagation()}>
        <IncludeToggle checked={checked} disabled={added !== null} onChange={onChange} label={title} />
      </span>
    </div>
  );
}
