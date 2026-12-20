/** Class for the accent title of a hovered card, matching `RaisedHoverShell`'s `active` contract. */
export function hoverTitleClass(active: boolean | undefined) {
  if (active === undefined) {
    return "text-stone-100 group-hover:text-[color:var(--accent)] group-focus-visible:text-[color:var(--accent)]";
  }
  return active ? "text-[color:var(--accent)]" : "text-stone-100";
}
