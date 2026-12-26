import { describe, expect, it } from "vitest";
import { gridPage, rowsToReveal } from "../../../src/components/dev-captures/useGridPage";

describe("gridPage", () => {
  it("shows 3 rows, then 2 more per step", () => {
    expect(gridPage(30, 3, 4)).toEqual({ visible: 12, remaining: 18, nextStep: 8, canShowLess: false });
    expect(gridPage(30, 5, 4)).toEqual({ visible: 20, remaining: 10, nextStep: 8, canShowLess: true });
    expect(gridPage(30, 7, 4)).toEqual({ visible: 28, remaining: 2, nextStep: 2, canShowLess: true });
    expect(gridPage(30, 9, 4)).toEqual({ visible: 30, remaining: 0, nextStep: 0, canShowLess: true });
  });

  it("offers neither button when everything fits in 3 rows", () => {
    expect(gridPage(12, 3, 4)).toEqual({ visible: 12, remaining: 0, nextStep: 0, canShowLess: false });
    expect(gridPage(5, 5, 2)).toMatchObject({ remaining: 0, canShowLess: false });
    expect(gridPage(0, 3, 4)).toMatchObject({ visible: 0, remaining: 0 });
  });
});

describe("rowsToReveal", () => {
  it("keeps 3 rows for entries already in them", () => {
    expect(rowsToReveal(0, 4)).toBe(3);
    expect(rowsToReveal(11, 4)).toBe(3);
  });

  it("grows in whole steps of 2 rows to reach the entry", () => {
    expect(rowsToReveal(12, 4)).toBe(5);
    expect(rowsToReveal(19, 4)).toBe(5);
    expect(rowsToReveal(20, 4)).toBe(7);
    expect(rowsToReveal(29, 3)).toBe(11);
    expect(gridPage(60, rowsToReveal(57, 4), 4).visible).toBeGreaterThan(57);
  });
});
