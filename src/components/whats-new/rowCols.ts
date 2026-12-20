// Column count that leaves no half-empty row: 3 as one strip, 4 as two pairs.
const COLS: Record<number, string> = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2" };

export function rowCols(count: number): string {
  return COLS[count] ?? (count % 2 === 0 ? "sm:grid-cols-2" : "sm:grid-cols-3");
}
