import type { RefObject } from "react";
import { ArrowUpRight, Check, Link2, PictureInPicture2 } from "lucide-react";
import { guideHost, type GuideOpenMode, type GuideResource } from "../../lib/guides";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection, type MenuAt } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { glanceAvailable, setSiteOpenPref, useGuideOpenPrefs } from "../openResource";

export function ResourceMenu({
  resource,
  at,
  onClose,
  onOpen,
}: {
  resource: GuideResource;
  at: MenuAt | null;
  card: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onOpen: (force?: GuideOpenMode) => void;
}) {
  const pref = useGuideOpenPrefs((s) => s[guideHost(resource.url).toLowerCase()]) ?? null;
  const icon = MUSIC_MENU_ICON_SIZE;
  const glance = glanceAvailable();
  const act = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const always = (mode: GuideOpenMode) => {
    const picked = (pref ?? resource.open) === mode;
    return (
      <MusicMenuRow
        tone={MUSIC_MENU_TONES.navigate}
        label={mode === "glance" ? "In glance" : "In browser"}
        active={picked}
        icon={mode === "glance" ? <PictureInPicture2 size={icon} strokeWidth={2.25} /> : <ArrowUpRight size={icon} strokeWidth={2.25} />}
        trailing={picked ? <Check size={13} strokeWidth={2.5} className="shrink-0 text-[color:var(--rf-menu-accent,var(--accent))]" /> : null}
        onClick={act(() => setSiteOpenPref(resource.url, mode === resource.open ? null : mode))}
      />
    );
  };
  return (
    <MusicFloatingMenu
      open={!!at}
      x={at?.x ?? 0}
      y={at?.y ?? 0}
      placement={at?.placement}
      theme="library"
      onClose={onClose}
      ariaLabel={`Actions for ${resource.name}`}
      measureKey={pref ?? ""}
    >
      <MusicMenuSection label="Open" tone={MUSIC_MENU_TONES.playback}>
        {glance ? (
          <MusicMenuRow
            tone={MUSIC_MENU_TONES.playback}
            label="Open in glance"
            icon={<PictureInPicture2 size={icon} strokeWidth={2.25} />}
            onClick={act(() => onOpen("glance"))}
          />
        ) : null}
        <MusicMenuRow
          tone={MUSIC_MENU_TONES.playback}
          label="Open in browser"
          icon={<ArrowUpRight size={icon} strokeWidth={2.25} />}
          onClick={act(() => onOpen("browser"))}
        />
      </MusicMenuSection>
      {glance ? (
        <MusicMenuSection label="Always open this site" tone={MUSIC_MENU_TONES.navigate}>
          {always("glance")}
          {always("browser")}
        </MusicMenuSection>
      ) : null}
      <MusicMenuSection label="Share" tone={MUSIC_MENU_TONES.file}>
        <MusicMenuRow
          tone={MUSIC_MENU_TONES.file}
          label="Copy link"
          icon={<Link2 size={icon} strokeWidth={2.25} />}
          onClick={act(() => void navigator.clipboard.writeText(resource.url).catch(() => {}))}
        />
      </MusicMenuSection>
    </MusicFloatingMenu>
  );
}
