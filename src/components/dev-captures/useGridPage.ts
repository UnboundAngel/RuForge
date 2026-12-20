import { useCallback, useEffect, useState } from "react";

const INITIAL_ROWS = 3;
const STEP_ROWS = 2;
const DEFAULT_COLUMNS = 4;

/** Rows needed so the entry at `index` renders; grows only in whole Show more steps. */
export function rowsToReveal(index: number, columns: number): number {
  const row = Math.floor(index / columns) + 1;
  if (row <= INITIAL_ROWS) return INITIAL_ROWS;
  return INITIAL_ROWS + STEP_ROWS * Math.ceil((row - INITIAL_ROWS) / STEP_ROWS);
}

export function gridPage(total: number, rows: number, columns: number) {
  const visible = Math.min(total, rows * columns);
  const remaining = total - visible;
  return {
    visible,
    remaining,
    nextStep: Math.min(remaining, STEP_ROWS * columns),
    canShowLess: rows > INITIAL_ROWS && total > INITIAL_ROWS * columns,
  };
}

/** Pages a CSS grid by whole rows. `gridRef` goes on the grid element so the column count follows its breakpoints. */
export function useGridPage(total: number, revealIndex: number | null) {
  const [grid, gridRef] = useState<HTMLElement | null>(null);
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);
  const [rows, setRows] = useState(INITIAL_ROWS);
  // Index where the last batch of newly shown entries starts, so their entrance can stagger from 0.
  const [batchStart, setBatchStart] = useState(0);

  useEffect(() => {
    if (!grid) return;
    const measure = () => {
      const n = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
      setColumns((prev) => (prev === n ? prev : n));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    return () => ro.disconnect();
  }, [grid]);

  const page = gridPage(total, rows, columns);

  useEffect(() => {
    if (revealIndex == null) return;
    const need = rowsToReveal(revealIndex, columns);
    if (need <= rows) return;
    setBatchStart(rows * columns);
    setRows(need);
  }, [revealIndex, columns, rows]);

  const showMore = useCallback(() => {
    setBatchStart(rows * columns);
    setRows(rows + STEP_ROWS);
  }, [rows, columns]);

  const showLess = useCallback(() => setRows(INITIAL_ROWS), []);

  return { ...page, gridRef, batchStart, showMore, showLess };
}
