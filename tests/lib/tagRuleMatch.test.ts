import { describe, expect, it } from "vitest";
import { LIBRARY_TAGS_FILE_VERSION, serializeLibraryTags } from "../../src/lib/libraryTags";
import { normalizeLibraryTags, parseLibraryTagsSnapshot } from "../../src/lib/libraryTagsNormalize";
import { ruleMatches, siteForTagName, siteOfSource, sourceFromUrl } from "../../src/lib/tagRuleMatch";

const rule = (field: "title" | "channel" | "description" | "site", text: string, op: "includes" | "is" = "includes") => ({
  field,
  op,
  text,
});

describe("site rules", () => {
  it("matches the stored source, extractor families included", () => {
    expect(ruleMatches(rule("site", "tiktok", "is"), { title: "a", source: "tiktok" })).toBe(true);
    expect(ruleMatches(rule("site", "twitch", "is"), { title: "a", source: "twitchvod" })).toBe(true);
    expect(ruleMatches(rule("site", "x", "is"), { title: "a", source: "twitter" })).toBe(true);
    expect(ruleMatches(rule("site", "youtube", "is"), { title: "a", source: "tiktok" })).toBe(false);
    expect(ruleMatches(rule("site", "local", "is"), { title: "a", source: null })).toBe(false);
    expect(ruleMatches(rule("site", "local", "is"), { title: "a", source: "local" })).toBe(true);
  });

  it("reads the site from a download link", () => {
    expect(sourceFromUrl("https://www.tiktok.com/@a/video/1")).toBe("tiktok");
    expect(sourceFromUrl("https://youtu.be/abc")).toBe("youtube");
    expect(sourceFromUrl("https://music.youtube.com/watch?v=1")).toBe("youtube_music");
    expect(sourceFromUrl("https://x.com/a/status/1")).toBe("x");
    expect(sourceFromUrl("https://notx.com/a")).toBeNull();
    expect(sourceFromUrl("not a link")).toBeNull();
    expect(siteOfSource(sourceFromUrl("https://music.youtube.com/watch?v=1"))).toBe("youtube");
  });

  it("names a site from a tag name", () => {
    expect(siteForTagName(" TikTok ")).toBe("tiktok");
    expect(siteForTagName("twitter")).toBe("x");
    expect(siteForTagName("Local files")).toBe("local");
    expect(siteForTagName("Minecraft")).toBeNull();
  });
});

describe("and conditions", () => {
  const both = { ...rule("site", "youtube", "is"), and: rule("title", "minecraft") };

  it("needs both halves", () => {
    expect(ruleMatches(both, { title: "Minecraft Hardcore", source: "youtube" })).toBe(true);
    expect(ruleMatches(both, { title: "Minecraft Hardcore", source: "tiktok" })).toBe(false);
    expect(ruleMatches(both, { title: "Terraria", source: "youtube" })).toBe(false);
  });

  it("an empty second half matches nothing", () => {
    expect(ruleMatches({ ...both, and: rule("title", "") }, { title: "Minecraft", source: "youtube" })).toBe(false);
  });
});

describe("channel handles", () => {
  it("matches the name or any handle, with or without @", () => {
    const input = { title: "a", channel: "Dream", channelAliases: ["@dreamwastaken"] };
    expect(ruleMatches(rule("channel", "@dreamwastaken", "is"), input)).toBe(true);
    expect(ruleMatches(rule("channel", "dreamwastaken", "is"), input)).toBe(true);
    expect(ruleMatches(rule("channel", "@dream", "is"), input)).toBe(true);
    expect(ruleMatches(rule("channel", "someone", "is"), input)).toBe(false);
  });
});

describe("loading rules", () => {
  it("keeps site and and fields, drops rules with a field this build does not know", () => {
    const state = normalizeLibraryTags({
      tags: [{ id: "t1", name: "TikTok" }],
      rules: [
        { id: "r1", field: "site", op: "includes", text: "tiktok", tagId: "t1", enabled: true },
        { id: "r2", field: "title", op: "includes", text: "a", and: { field: "channel", op: "is", text: "b" }, tagId: "t1", enabled: true },
        { id: "r3", field: "duration", op: "is", text: "1", tagId: "t1", enabled: true },
        { id: "r4", field: "title", op: "is", text: "a", and: { field: "duration", text: "1" }, tagId: "t1", enabled: true },
      ],
    });
    expect(state.rules.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(state.rules[0]).toMatchObject({ field: "site", op: "is", text: "tiktok" });
    expect(state.rules[1].and).toEqual({ field: "channel", op: "is", text: "b" });
  });

  it("saves as version 2 and round-trips", () => {
    const state = normalizeLibraryTags({
      tags: [{ id: "t1", name: "x" }],
      rules: [{ id: "r1", field: "site", op: "is", text: "x", tagId: "t1", enabled: true }],
    });
    const snap = parseLibraryTagsSnapshot(serializeLibraryTags(state, 5));
    expect(LIBRARY_TAGS_FILE_VERSION).toBe(2);
    expect(snap?.version).toBe(2);
    expect(snap?.state.rules[0]).toMatchObject({ field: "site", text: "x" });
  });
});
