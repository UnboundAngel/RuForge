import { describe, expect, it } from "vitest";
import { placeId } from "../../../src/components/music/musicLibrarySidebar";

describe("placeId", () => {
  const ids = ["a", "b", "c", "d"];

  it("moves an id before or after the target", () => {
    expect(placeId(ids, "d", "b", "before")).toEqual(["a", "d", "b", "c"]);
    expect(placeId(ids, "a", "c", "after")).toEqual(["b", "c", "a", "d"]);
    expect(placeId(ids, "b", "d", "after")).toEqual(["a", "c", "d", "b"]);
  });

  it("leaves the order alone for a self drop or an unknown target", () => {
    expect(placeId(ids, "b", "b", "before")).toBe(ids);
    expect(placeId(ids, "b", "zz", "after")).toBe(ids);
  });
});
