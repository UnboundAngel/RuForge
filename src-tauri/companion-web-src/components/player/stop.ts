import type { MouseEvent } from "react";

export const stop = (e: MouseEvent) => e.stopPropagation();
