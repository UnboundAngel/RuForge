export type MusicDragReturn = {
  /** The drag is over the page at the event's point; true when a zone there takes it. */
  over: (e: DragEvent) => boolean;
  leave: () => void;
  drop: (e: DragEvent) => void;
};

/**
 * Linux: a song dragged out of the window stays GTK's file drag when it comes back, so the page
 * hears only HTML5 drag events, never pointer moves. These hand it back to the in-app drag until
 * `stop`. Capture phase on the window with propagation stopped: the File Explorer intake, link
 * intake and navigation guard never see RuForge's own drag.
 */
export function followMusicDragReturn(h: MusicDragReturn, target: EventTarget = window): () => void {
  const onOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const takes = h.over(e);
    if (e.dataTransfer) e.dataTransfer.dropEffect = takes ? "copy" : "none";
  };
  const onLeave = (e: DragEvent) => {
    e.stopPropagation();
    if (e.relatedTarget == null) h.leave();
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    h.drop(e);
  };
  const listeners: [string, (e: DragEvent) => void][] = [
    ["dragenter", onOver],
    ["dragover", onOver],
    ["dragleave", onLeave],
    ["drop", onDrop],
  ];
  for (const [type, fn] of listeners) target.addEventListener(type, fn as EventListener, true);
  return () => {
    for (const [type, fn] of listeners) target.removeEventListener(type, fn as EventListener, true);
  };
}
