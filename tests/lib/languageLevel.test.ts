import { languageLevelLabel, parseLanguageLevel } from "@/lib/languageLevel";
import { describe, expect, it } from "vitest";

describe("languageLevelLabel", () => {
  it.each([
    ["C1 (Full Professional)", "C1"],
    ["A2 (Actively Improving)", "A2"],
    ["Native", "Native"],
    ["", ""],
    ["  B2  ", "B2"],
    ["(Fluent)", "Fluent"],
  ])("maps %j to %j", (input, label) => {
    expect(languageLevelLabel(input)).toBe(label);
  });

  it("treats null and undefined as empty", () => {
    expect(languageLevelLabel(null)).toBe("");
    expect(languageLevelLabel(undefined)).toBe("");
  });
});

describe("parseLanguageLevel", () => {
  it.each([
    ["A1", 1],
    ["A2", 2],
    ["B1", 3],
    ["B2", 3],
    ["C1", 4],
    ["C2", 5],
  ])("maps CEFR %s to %i", (input, level) => {
    expect(parseLanguageLevel(input)).toBe(level);
  });

  it("is case-insensitive for CEFR", () => {
    expect(parseLanguageLevel("c1")).toBe(4);
    expect(parseLanguageLevel("b2")).toBe(3);
  });

  it("uses the first CEFR token found", () => {
    expect(parseLanguageLevel("B2 (working toward C1)")).toBe(3);
    expect(parseLanguageLevel("Fluent, C2")).toBe(5);
  });

  it.each([
    ["Native", 5],
    ["Mother tongue", 5],
    ["Bilingual", 5],
    ["Fluent", 5],
    ["Proficient", 5],
    ["Advanced", 4],
    ["Upper intermediate", 3],
    ["Intermediate", 3],
    ["Conversational", 3],
    ["Elementary", 2],
    ["Basic", 2],
    ["Beginner", 1],
  ])("maps %s to %i", (input, level) => {
    expect(parseLanguageLevel(input)).toBe(level);
    expect(parseLanguageLevel(input.toUpperCase())).toBe(level);
  });

  it("returns null for unknown or empty text", () => {
    expect(parseLanguageLevel("")).toBeNull();
    expect(parseLanguageLevel("Good")).toBeNull();
    expect(parseLanguageLevel("D1")).toBeNull();
  });
});
