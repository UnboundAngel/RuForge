import type { GameOverlayStatePayload } from "../lib/gameOverlayEvents";
import { emitGameOverlayAction } from "../lib/gameOverlayHost";
import { EmptyState, PanelIcon } from "./panelChrome";
import { PANEL_ICONS, pinIcon, iconBtn } from "./panelTokens";

export function GlanceBody({
  glance,
  hasGame,
}: {
  glance: GameOverlayStatePayload["glance"];
  hasGame: boolean;
}) {
  if (!hasGame) {
    return (
      <EmptyState
        icon={<PanelIcon name={PANEL_ICONS.noGame} size={22} />}
        label="No game focused"
      />
    );
  }
  if (glance?.pinned) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-2 p-2.5">
        <div className="flex items-center gap-2 rounded-[12px] bg-[color:var(--rf-well-raised)] px-2.5 py-2">
          <div className="min-w-0 flex-1 truncate text-[12px] font-semibold text-stone-100">
            {glance.pinned.name}
          </div>
          <button
            type="button"
            data-tooltip="Open pinned guide"
            className="shrink-0 rounded-[10px] bg-[color:var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-black transition-transform active:scale-[0.97]"
            onClick={() =>
              void emitGameOverlayAction({
                type: "openGlance",
                url: glance.pinned!.url,
                name: glance.pinned!.name,
              })
            }
          >
            Open
          </button>
        </div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto rf-scrollbar">
          {glance.resources.map((r) => (
            <li
              key={r.url}
              className="flex items-center gap-1 rounded-[12px] px-1.5 py-1 hover:bg-[color:var(--rf-well-raised)]"
            >
              <div className="min-w-0 flex-1 truncate text-[12px] font-medium text-stone-200">
                {r.name}
              </div>
              <button
                type="button"
                data-tooltip={r.pinned ? "Unpin" : "Pin"}
                aria-label={r.pinned ? "Unpin" : "Pin"}
                className={iconBtn("!h-7 !w-7")}
                onClick={() =>
                  void emitGameOverlayAction(
                    r.pinned
                      ? { type: "unpinGlance" }
                      : { type: "pinGlance", url: r.url, name: r.name },
                  )
                }
              >
                <PanelIcon
                  name={pinIcon(r.pinned)}
                  size={15}
                  className={r.pinned ? "text-[color:var(--accent)]" : undefined}
                />
              </button>
              <button
                type="button"
                data-tooltip="Open"
                className="rounded-[8px] px-2 py-1 text-[11px] font-semibold text-stone-300 hover:bg-[color:var(--rf-field)] hover:text-stone-100"
                onClick={() =>
                  void emitGameOverlayAction({
                    type: "openGlance",
                    url: r.url,
                    name: r.name,
                  })
                }
              >
                Open
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-2.5">
      <p className="m-0 text-[12px] leading-snug text-stone-500">
        No pinned guide for {glance?.gameName ?? "this game"}.
      </p>
      {glance && glance.resources.length > 0 ? (
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto rf-scrollbar">
          {glance.resources.map((r) => (
            <li
              key={r.url}
              className="flex items-center gap-1 rounded-[12px] px-1.5 py-1 hover:bg-[color:var(--rf-well-raised)]"
            >
              <div className="min-w-0 flex-1 truncate text-[12px] font-medium text-stone-200">
                {r.name}
              </div>
              <button
                type="button"
                data-tooltip="Pin"
                aria-label="Pin"
                className={iconBtn("!h-7 !w-7")}
                onClick={() =>
                  void emitGameOverlayAction({
                    type: "pinGlance",
                    url: r.url,
                    name: r.name,
                  })
                }
              >
                <PanelIcon name={PANEL_ICONS.pin} size={15} />
              </button>
              <button
                type="button"
                data-tooltip="Open"
                className="rounded-[8px] px-2 py-1 text-[11px] font-semibold text-stone-300 hover:bg-[color:var(--rf-field)] hover:text-stone-100"
                onClick={() =>
                  void emitGameOverlayAction({
                    type: "openGlance",
                    url: r.url,
                    name: r.name,
                  })
                }
              >
                Open
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<PanelIcon name={PANEL_ICONS.glance} size={22} />}
          label="Pin a guide on the Guides tab"
        />
      )}
    </div>
  );
}
