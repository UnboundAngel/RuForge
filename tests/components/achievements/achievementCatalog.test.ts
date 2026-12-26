import { describe, expect, it } from "vitest";
import { FAMILIES, FAMILY_ORDER, RANK_NAME, achievementTier, lookFor, markFor } from "../../../src/components/achievements/achievementCatalog";
import { familyProgress, showcaseOrder } from "../../../src/components/achievements/useAchievements";

describe("starter tier", () => {
  const tiers = FAMILIES.starter.tiers;

  it("has the four firsts, all in the starter rank", () => {
    expect(tiers.map((t) => t.id)).toEqual(["starter:download", "starter:listen", "starter:playlist", "starter:follow"]);
    expect(tiers.every((t) => t.rank === "starter")).toBe(true);
    expect(tiers.map((t) => t.title)).toEqual(["First download", "First listen", "First playlist", "First follow"]);
    expect(RANK_NAME.starter).toBe("Starter");
    expect(lookFor("starter", "card")).toBe("starter");
  });

  it("resolves from a bell row id and gives each first its own glyph", () => {
    expect(achievementTier("stats:starter:listen")?.family).toBe("starter");
    expect(tiers.map(markFor)).toEqual(["downloads", "listen", "playlists", "follow"]);
    expect(markFor(FAMILIES.data.tiers[0])).toBe("data");
  });

  it("leads the catalog so the page and the hero start with it", () => {
    expect(FAMILY_ORDER[0]).toBe("starter");
  });

  it("chases the first open starter whatever order they unlocked in", () => {
    const crossed = new Map([
      ["starter:listen", 200],
      ["starter:follow", 100],
    ]);
    const fam = familyProgress("starter", 0, crossed);
    expect(fam.reachedAt).toEqual([null, 200, null, 100]);
    expect(fam.next?.id).toBe("starter:download");
    expect(fam.best?.id).toBe("starter:listen");
    expect(fam.progress).toBe(0.5);
    expect(fam.toGo).toBe("Download anything");
  });

  it("completes cleanly and sorts below any ladder tier in the showcase", () => {
    const all = new Map(tiers.map((t, i) => [t.id, i + 1] as const));
    const done = familyProgress("starter", 0, all);
    expect(done.next).toBeNull();
    expect(done.toGo).toBeNull();
    const ladder = familyProgress("downloads", 100, new Map([["downloads:100", 5]]));
    expect(showcaseOrder([done, ladder])[0].def.family).toBe("downloads");
  });
});
