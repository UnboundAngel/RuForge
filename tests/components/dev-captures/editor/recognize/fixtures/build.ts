import { POSITIVES } from "./cases";
import { NEGATIVES } from "./negatives";
import { rand } from "./synth";
import type { Fixture } from "./synth";

/** FNV-1a, so each case keeps its stroke when others are added. */
function seedOf(name: string) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function synthCases(): Fixture[] {
  const make = ([name, expect, gen, flags]: (typeof POSITIVES)[number]): Fixture => ({ name, expect, ...flags, ...gen(rand(seedOf(name))) });
  return [...POSITIVES.map(make), ...NEGATIVES.map(([name, expect, gen]) => make([name, expect, gen]))];
}
