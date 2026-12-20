/** "Reached Dec 5, 2026" in the same words the milestone generator uses. */
export function reachedLabel(ms: number): string {
  return `Reached ${new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}
