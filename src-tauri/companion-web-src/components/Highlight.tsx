/** Brightens the first match of `q` (already lowercase) and leaves the rest to the muted parent color. */
function Highlight({ text, q }: { text: string; q: string }) {
  const at = q ? text.toLowerCase().indexOf(q) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <b className="ph-hit">{text.slice(at, at + q.length)}</b>
      {text.slice(at + q.length)}
    </>
  );
}

/** List row title; with a search term the title mutes so only the match stays bright. */
export function RowTitle({ text, mark }: { text: string; mark?: string }) {
  return (
    <span className={`ph-row-title${mark ? " ph-row-title--q" : ""}`}>
      {mark ? <Highlight text={text} q={mark} /> : text}
    </span>
  );
}
