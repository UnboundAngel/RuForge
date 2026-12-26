import { FileQuestion } from "@/components/icons/blade/icons";
import { pathSegments, pathSeparator } from "@/lib/pathKey";

type Props = {
  paths: string[];
  onRemove: () => void;
};

const SHOWN = 50;

function splitPath(path: string) {
  const parts = pathSegments(path);
  const name = parts.pop() ?? path;
  return { name: name.replace(/\.[^.]+$/, ""), folder: parts.join(pathSeparator(path)) };
}

/** Songs whose files are gone, greyed out, with the way to bring them back. */
export function MusicPlaylistMissing({ paths, onRemove }: Props) {
  if (paths.length === 0) return null;
  return (
    <section className="px-6 pt-4 pb-2">
      <div className="flex items-center gap-3 px-4 pb-2 text-xs text-[color:var(--music-text-secondary)]">
        <span className="flex-1">
          {paths.length === 1 ? "1 song can't be found." : `${paths.length} songs can't be found.`} Moved them? Drop
          the folder from your file manager here.
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="shrink-0 font-semibold text-[color:var(--music-text-primary)] hover:underline"
        >
          Remove from playlist
        </button>
      </div>
      {paths.slice(0, SHOWN).map((path) => {
        const { name, folder } = splitPath(path);
        return (
          <div key={path} className="flex items-center gap-3 rounded-md px-4 py-2 opacity-40" data-tooltip={path}>
            <FileQuestion size={16} className="shrink-0 text-white/70" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-white">{name}</span>
              <span className="block truncate text-xs text-white/60">{folder}</span>
            </span>
          </div>
        );
      })}
      {paths.length > SHOWN && (
        <p className="px-4 py-2 text-xs text-white/40">and {paths.length - SHOWN} more</p>
      )}
    </section>
  );
}
