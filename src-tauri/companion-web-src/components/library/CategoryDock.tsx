import type { LibrarySection } from "../../types";
import { CATEGORIES } from "./CategoryList";
import { SECTION_LABEL } from "./libraryView";
import "./dock.css";

/**
 * The compact Library bar the category rows collapse into. Two zero-height sticky layers: the
 * fill sits under the rows so their glyphs stay visible while they fly up into it, the title
 * and icons sit over them. useCategoryCollapse drives both from the scroll position.
 */
export function CategoryDock({ onOpen }: { onOpen: (section: LibrarySection) => void }) {
  return (
    <>
      <div className="ph-lib-dockbg" aria-hidden>
        <span className="ph-lib-dock-fill" data-dock-fill />
      </div>
      {/* The rows stay the accessible way in; this is their visual stand-in once scrolled. */}
      <div className="ph-lib-dock" aria-hidden data-dock>
        <span className="ph-lib-dock-title" data-dock-title>Library</span>
        <div className="ph-lib-dock-icons">
          {CATEGORIES.map(({ id, Icon }) => (
            <button
              key={id}
              type="button"
              tabIndex={-1}
              className="ph-lib-dock-btn"
              data-dock-slot
              aria-label={SECTION_LABEL[id]}
              onClick={() => onOpen(id)}
            >
              <Icon size={24} strokeWidth={1.9} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
