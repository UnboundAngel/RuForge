import { useCallback, useEffect, useState } from "react";
import { useSystemCenterStore } from "@/components/system-center/systemCenterStore";
import { setNativeSurfaceCoveredBy } from "@/lib/nativeSurfaceCover";
import { registerStatsExtraSlotPreview } from "@/lib/statsExtraSlotPreview";
import { useNotificationCenterStore } from "@/notifications/notificationCenterStore";
import { recordNotification } from "@/notifications/recordNotification";
import { OPEN_NOTE_EVENT } from "@/notifications/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { entriesExpired, NOTE_ID, openRecap, RECAP_YEAR } from "./note";
import { loadRecap, readyRecap, type Recap } from "./recapLoader";
import { RecapSlideshow } from "./RecapSlideshow";
import { noteArt } from "./share/noteArt";

const isPosted = () => useRuforgeStore.getState().settings.shownNotes?.includes(NOTE_ID) ?? false;

/** A dev profile can still hold the note from before it had art. No release ever posted that one. */
const isOutdated = (s: { local: { id: string; thumbnail: string | null }[] }) =>
  import.meta.env.DEV && s.local.some((n) => n.id === NOTE_ID && !n.thumbnail);

/** Posts the bell note once ever, when the recap can open at once. The flag lives in settings because read notes get pruned. */
async function postNote() {
  const recap = await loadRecap();
  const done = () => isPosted() && !isOutdated(useNotificationCenterStore.getState());
  if (!recap || recap.sample || done()) return;
  const thumbnail = await noteArt(RECAP_YEAR, recap.cast);
  if (done() || (isPosted() && !thumbnail)) return;
  const { settings, updateSetting } = useRuforgeStore.getState();
  if (!isPosted()) void updateSetting("shownNotes", [...(settings.shownNotes ?? []), NOTE_ID]);
  recordNotification({
    id: NOTE_ID,
    source: "stats",
    kind: "app-note",
    title: `Your ${RECAP_YEAR} in RuForge is ready`,
    subtitle: null,
    thumbnail,
    channelId: null,
    createdAt: Date.now(),
    read: false,
    keepUnread: true,
    actions: ["open-note"],
    ref: {},
  });
}

function Show({ onClose }: { onClose: () => void }) {
  const [recap, setRecap] = useState<Recap | null>(readyRecap);

  useEffect(() => {
    // Both sit on a higher z tier than the slideshow.
    useSystemCenterStore.getState().hide();
    useRuforgeStore.getState().closeSettings();
    setNativeSurfaceCoveredBy("overlay", true);
    return () => setNativeSurfaceCoveredBy("overlay", false);
  }, []);

  useEffect(() => {
    let live = true;
    const settle = (next: Recap | null) => {
      if (!live) return;
      if (next) return setRecap(next);
      useRuforgeStore.getState().notify("Could not load your recap", "error");
      onClose();
    };
    loadRecap(true).then(settle, () => settle(null));
    return () => {
      live = false;
    };
  }, [onClose]);

  return <RecapSlideshow recap={recap} onClose={onClose} />;
}

export function RecapHost() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const posted = useRuforgeStore((s) => s.settings.shownNotes?.includes(NOTE_ID) ?? false);
  const waiting = useNotificationCenterStore((s) => s.local.some((n) => n.id === NOTE_ID && !n.read));

  useEffect(() => {
    // The loading poster needs its type at once.
    void document.fonts.load("40px Anton");
    const onOpen = (e: Event) => {
      if ((e as CustomEvent<string>).detail === NOTE_ID) setOpen(true);
    };
    window.addEventListener(OPEN_NOTE_EVENT, onOpen);
    const unregister = import.meta.env.DEV ? registerStatsExtraSlotPreview(openRecap) : undefined;
    return () => {
      window.removeEventListener(OPEN_NOTE_EVENT, onOpen);
      unregister?.();
    };
  }, []);

  const outdated = useNotificationCenterStore(isOutdated);

  useEffect(() => {
    if (entriesExpired()) return;
    if (!posted || outdated) postNote().catch(console.error);
    else if (waiting) loadRecap().catch(console.error);
  }, [posted, waiting, outdated]);

  return open ? <Show onClose={close} /> : null;
}
