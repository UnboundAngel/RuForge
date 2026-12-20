import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";

import { buildMusicDragGhost, type MusicDragGhost } from "@/components/music/musicDragImage";

const CARD_CHANGED_EVENT = "drag-card:changed";

type DragCard = MusicDragGhost & { generation: number };

/** The drag card in its own click-through window, shown while a library file is dragged outside RuForge. */
export default function DragCardApp() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.add("ruforge-overlay-root");
    // The mount paint and each ping race; a reply that lands late must not cover a newer card.
    let shown = 0;
    const paint = async () => {
      const card = await invoke<DragCard | null>("drag_card");
      const host = hostRef.current;
      if (!host || !card || card.generation <= shown) return;
      shown = card.generation;
      host.replaceChildren(buildMusicDragGhost(card));
      await waitForCover(host);
      if (card.generation !== shown) return;
      // The follower keeps the window hidden until this, so a drag never shows the previous card.
      await invoke("drag_card_painted", { generation: card.generation });
    };
    void paint().catch(() => {});
    const off = listen(CARD_CHANGED_EVENT, () => void paint().catch(() => {}));
    return () => {
      void off.then((fn) => fn());
      document.documentElement.classList.remove("ruforge-overlay-root");
    };
  }, []);

  return <div ref={hostRef} className="rf-drag-card-host" />;
}

/** The OS drag freezes the app's file serving, so a cover still loading would stay blank until the drop. */
function waitForCover(host: HTMLElement): Promise<unknown> {
  const imgs = [...host.querySelectorAll("img")];
  return Promise.all(imgs.map((img) => img.decode().catch(() => {})));
}
