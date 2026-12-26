import { describe, expect, it } from "vitest";
import {
  draftFromPreview,
  guideSlug,
  matchGuidesGame,
  normalizeGuideUrl,
  validateSuggestion,
  type GuidesIndexEntry,
} from "../../../src/games/lib/guides";

describe("draftFromPreview", () => {
  it("drops the site name half of a title", () => {
    expect(
      draftFromPreview({ title: "Hollow Knight Interactive Map - Map Genie", siteName: "Map Genie", description: "All 2000 markers." }),
    ).toEqual({ name: "Hollow Knight Interactive Map", line: "All 2000 markers." });
    expect(draftFromPreview({ title: "Hallownest | Hollow Knight Wiki", siteName: "Hollow Knight Wiki" }).name).toBe(
      "Hallownest",
    );
    expect(draftFromPreview({ siteName: "speedrun.com" }).name).toBe("speedrun.com");
  });

  it("clips a long description at a sentence or word", () => {
    const long = `${"Every boss, charm and secret. ".repeat(4)}${"word ".repeat(30)}`;
    const { line } = draftFromPreview({ description: long });
    expect(line.length).toBeLessThanOrEqual(160);
    expect(line.endsWith(".")).toBe(true);
    expect(draftFromPreview({ description: "word ".repeat(60) }).line).toMatch(/word\.\.\.$/);
  });
});

const INDEX: GuidesIndexEntry[] = [
  { slug: "minecraft", name: "Minecraft", msStoreId: "9NBLGGH2JHXJ" },
  { slug: "elden-ring", name: "ELDEN RING", steamAppId: 1245620 },
  { slug: "hades-ii", name: "Hades II" },
];

describe("matchGuidesGame", () => {
  it("matches on the Steam id before the name", () => {
    expect(matchGuidesGame({ name: "Something else", steamAppId: 1245620 }, INDEX)?.slug).toBe("elden-ring");
  });

  it("maps xboxProductId onto msStoreId, ignoring case", () => {
    expect(matchGuidesGame({ name: "Minecraft Bedrock", xboxProductId: "9nblggh2jhxj" }, INDEX)?.slug).toBe("minecraft");
  });

  it("falls back to the slug of the name when the ids miss", () => {
    expect(matchGuidesGame({ name: "Hades II", steamAppId: 1 }, INDEX)?.slug).toBe("hades-ii");
    expect(matchGuidesGame({ name: "Unknown Game" }, INDEX)).toBeNull();
  });

  const ALIASED: GuidesIndexEntry[] = [
    { slug: "hades-ii", name: "Hades II" },
    { slug: "minecraft-java", name: "Minecraft: Java Edition", aliases: ["Minecraft", "MC Java"] },
  ];

  it("matches an alias by its slug after the name misses", () => {
    expect(matchGuidesGame({ name: "Minecraft" }, ALIASED)?.slug).toBe("minecraft-java");
    expect(matchGuidesGame({ name: "mc java" }, ALIASED)?.slug).toBe("minecraft-java");
  });

  it("returns null when no alias matches", () => {
    expect(matchGuidesGame({ name: "Minecraft Dungeons" }, ALIASED)).toBeNull();
  });

  it("handles entries without an aliases field", () => {
    expect(matchGuidesGame({ name: "Hades II" }, ALIASED)?.slug).toBe("hades-ii");
    expect(matchGuidesGame({ name: "Hades" }, [{ slug: "hades-ii", name: "Hades II" }])).toBeNull();
  });
});

describe("guideSlug", () => {
  it("follows the Worker's slug rules", () => {
    expect(guideSlug("Baldur's Gate 3")).toBe("baldurs-gate-3");
    expect(guideSlug("Pokémon Legends: Z-A")).toBe("pokemon-legends-z-a");
    expect(guideSlug("Ratchet & Clank")).toBe("ratchet-and-clank");
  });
});

describe("validateSuggestion", () => {
  const ok = { section: "Wikis", url: "minecraft.wiki", name: "Minecraft Wiki", line: "Blocks and mobs.", open: "glance" as const, credit: "" };

  it("accepts a bare domain and adds https", () => {
    expect(validateSuggestion(ok)).toEqual({});
    expect(normalizeGuideUrl("minecraft.wiki")).toBe("https://minecraft.wiki/");
  });

  it("rejects what the Worker rejects", () => {
    expect(normalizeGuideUrl("http://minecraft.wiki")).toBeNull();
    expect(normalizeGuideUrl("https://localhost/x")).toBeNull();
    expect(normalizeGuideUrl("https://10.0.0.1/")).toBeNull();
    expect(normalizeGuideUrl("https://example.com:8443/")).toBeNull();
    for (const local of ["https://localhost./", "https://printer.lan/", "https://nas.home.arpa./", "https://box.LOCAL/", "intranet."]) {
      expect(normalizeGuideUrl(local)).toBeNull();
    }
    expect(normalizeGuideUrl("https://minecraft.wiki./w/Creeper")).toBe("https://minecraft.wiki/w/Creeper");
    expect(validateSuggestion({ ...ok, name: "safe\u202Eexe" }).name).toBe("Remove the special characters.");
    const bad = validateSuggestion({ ...ok, name: "x".repeat(81), line: "  ", credit: "y".repeat(49) });
    expect(Object.keys(bad).sort()).toEqual(["credit", "line", "name"]);
  });
});
