import { describe, expect, it } from "vitest";
import { FAMILIES, FAMILY_ORDER } from "../../../../src/components/achievements/achievementCatalog";
import { CARD_NOTES } from "../../../../src/components/achievements/page/cardNotes";

describe("card notes", () => {
  it("has a note for every tier and none for retired ids", () => {
    const ids = FAMILY_ORDER.flatMap((f) => FAMILIES[f].tiers.map((t) => t.id));
    expect(ids.filter((id) => !CARD_NOTES[id])).toEqual([]);
    expect(Object.keys(CARD_NOTES).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it("keeps every note short enough for the slip on a deck card", () => {
    expect(Object.entries(CARD_NOTES).filter(([, n]) => n.length > 90)).toEqual([]);
  });
});
