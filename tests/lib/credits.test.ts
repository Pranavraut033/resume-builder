import { creditsTwoUp } from "@/components/job-v2/engine/credits";
import { describe, expect, it } from "vitest";

/** Builds an item whose `title — venue` string is exactly `total` characters. */
function itemOfLength(total: number) {
  // " — " is 3 characters.
  return { title: "T".repeat(total - 3 - 1), venue: "V" };
}

describe("creditsTwoUp", () => {
  it("is false for no items", () => {
    expect(creditsTwoUp([])).toBe(false);
  });

  it("is false with fewer than 4 items", () => {
    const items = [1, 2, 3].map(() => ({ title: "Short", venue: "Venue" }));
    expect(creditsTwoUp(items)).toBe(false);
  });

  it("is true with exactly 4 short items", () => {
    const items = [1, 2, 3, 4].map(() => ({ title: "Short", venue: "Venue" }));
    expect(creditsTwoUp(items)).toBe(true);
  });

  it("is true when every line is exactly 40 characters", () => {
    const items = [1, 2, 3, 4].map(() => itemOfLength(40));
    expect(`${items[0].title} — ${items[0].venue}`).toHaveLength(40);
    expect(creditsTwoUp(items)).toBe(true);
  });

  it("is false when one line is 41 characters", () => {
    const items = [
      itemOfLength(40),
      itemOfLength(40),
      itemOfLength(40),
      itemOfLength(41),
    ];
    expect(`${items[3].title} — ${items[3].venue}`).toHaveLength(41);
    expect(creditsTwoUp(items)).toBe(false);
  });

  it("treats missing title/venue as empty strings", () => {
    const items = [{}, {}, {}, { title: "Only title" }];
    expect(creditsTwoUp(items)).toBe(true);
  });
});
