import { useState } from "react";
import { ChevronRight, Eye, Wrench } from "lucide-react";
import type { PastRelease, ReleaseGroup } from "@/lib/releaseNotes";
import ReleaseGroupList, { releaseGroupView } from "../../../website/src/components/ReleaseGroupList";
import { partsPanelId } from "../../../website/src/components/PartsTray";
import { releaseDate, tally } from "./releaseFormat";
import "./releaseLanes.css";

/** Look leads: it is what people come to the changelog for. Same lanes as ReleaseLanes.astro on the site. */
const LANES = [
  { tag: "look", title: "Front end", icon: <Eye size={16} strokeWidth={2.2} aria-hidden /> },
  { tag: "under-the-hood", title: "Back end", icon: <Wrench size={15} strokeWidth={2.2} aria-hidden /> },
] as const;

export function ReleaseLanes({ groups, idPrefix, ruled = false }: { groups: ReleaseGroup[]; idPrefix: string; ruled?: boolean }) {
  const lanes = LANES.map((lane) => ({
    ...lane,
    groups: groups.filter((g) => g.tag === lane.tag).map((g) => releaseGroupView(g, partsPanelId(`${idPrefix}-group`, g.headline))),
  })).filter((lane) => lane.groups.length);
  return (
    <div className="release-lanes">
      {lanes.map((lane) => (
        <section key={lane.tag} className={`release-lane release-lane--${lane.tag}`} aria-label={lane.title}>
          <h4 className="release-lane__title">
            <span className="release-lane__icon">{lane.icon}</span>
            <span className="release-lane__name">{lane.title}</span>
            <span className="release-lane__count">{lane.groups.length}</span>
          </h4>
          <ReleaseGroupList groups={lane.groups} ruled={ruled} back={lane.tag === "under-the-hood"} />
        </section>
      ))}
    </div>
  );
}

/** ReleaseArchiveItem.astro: the row is the card's header and the notes fold out inside it by height. */
export function PastReleaseCard({ release }: { release: PastRelease }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const bodyId = `sc-v${release.version.replace(/\./g, "-")}-notes`;
  return (
    <article className="archive" data-open={open}>
      <button
        type="button"
        className="archive__row"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => {
          setMounted(true);
          setOpen((v) => !v);
        }}
      >
        <span className="archive__title">
          {release.date ? <span className="archive__date">{releaseDate(release.date)}</span> : null}
          <span className="archive__toggle">v{release.version}</span>
        </span>
        <span className="archive__tally">{tally(release.additions.length, release.fixes.length)}</span>
        <span className="archive__chevron" aria-hidden>
          <ChevronRight size={16} />
        </span>
      </button>
      <div id={bodyId} className="archive__collapse" inert={!open || undefined}>
        <div className="archive__collapse-inner">
          {/* Mounted on first open so twenty releases cost twenty headers, then kept so closing can fold. */}
          {mounted ? (
            <div className="archive__body">
              <ReleaseLanes groups={release.groups} idPrefix={`v${release.version}`} ruled />
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
