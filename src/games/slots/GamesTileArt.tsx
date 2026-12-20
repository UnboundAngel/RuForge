import type { ReactNode } from "react";
import { useImageFallback } from "@/components/ui/useImageFallback";
import { useGameIconsStore } from "@/lib/gameIconsStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useArtStore, useGameArt } from "../lib/gameArt";

const SHOWN_ICONS = 4;

/** What's new Games card: one of the user's games as the wallpaper (else `fallback`), their game icons along the bottom. */
export function GamesTileArt({ fallback }: { fallback: ReactNode }) {
  const games = useRuforgeStore((s) => s.settings.games);
  const icons = useGameIconsStore((s) => s.icons);
  // Steam heroes are the most reliable wide art, so a Steam game leads when there is one.
  const lead = games.find((g) => g.steamAppId != null) ?? games[0];
  const store = useArtStore(lead?.id ?? null, lead?.name, {
    steamAppId: lead?.steamAppId,
    xboxProductId: lead?.xboxProductId,
  });
  const { hero } = useGameArt(lead?.id ?? null, store);
  const wallpaper = useImageFallback(hero);
  const shown = [...new Set(games.flatMap((g) => icons[g.id] ?? []))].slice(0, SHOWN_ICONS);
  if (!wallpaper.src && shown.length === 0) return <>{fallback}</>;
  return (
    <span className="absolute inset-0 overflow-hidden">
      {wallpaper.src ? (
        <img
          src={wallpaper.src}
          onError={wallpaper.onError}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        fallback
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 via-45% to-transparent" />
      <span className="absolute bottom-3 left-3 flex gap-2.5">
        {shown.map((src) => (
          <img key={src} src={src} alt="" draggable={false} className="rf-wn-art-float size-9 rounded-[10px] object-cover" />
        ))}
      </span>
    </span>
  );
}
