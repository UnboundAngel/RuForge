import { describe, expect, it } from "vitest";
import { scopeStillApplies } from "../../../src/games/lib/scopeStillApplies";

const search = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

describe("scopeStillApplies", () => {
  it("keeps the scope while the search names the game", () => {
    expect(scopeStillApplies(search("Elden Ring boss guide"), "Elden Ring")).toBe(true);
    expect(scopeStillApplies(search("elden   RING"), "Elden Ring")).toBe(true);
    expect(scopeStillApplies("https://www.youtube.com/results?search_query=elden+ring+lore", "Elden Ring")).toBe(true);
  });

  it("ends the scope when the search drops the game name", () => {
    expect(scopeStillApplies(search("lofi beats"), "Elden Ring")).toBe(false);
    expect(scopeStillApplies(search("elden"), "Elden Ring")).toBe(false);
    expect(scopeStillApplies("https://www.youtube.com/results", "Elden Ring")).toBe(false);
  });

  it("keeps the scope on pages that are not a search", () => {
    expect(scopeStillApplies("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "Elden Ring")).toBe(true);
    expect(scopeStillApplies("https://www.youtube.com/@CaseOh", "Elden Ring")).toBe(true);
    expect(scopeStillApplies("https://www.youtube.com/", "Elden Ring")).toBe(true);
  });
});
