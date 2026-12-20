import { describe, expect, it } from "vitest";

import { lintCoverLetter } from "@/lib/proofread/coverLetterLint";

const words = (n: number) => Array(n).fill("word").join(" ");
const rules = (text: string) => lintCoverLetter(text).map((f) => f.rule);

describe("lintCoverLetter", () => {
  it("passes a letter of normal length with no tells", () => {
    expect(lintCoverLetter(words(250))).toEqual([]);
  });

  it("flags too short and too long, not the 180 and 400 edges", () => {
    expect(rules(words(179))).toContain("word-count");
    expect(rules(words(401))).toContain("word-count");
    expect(rules(words(180))).not.toContain("word-count");
    expect(rules(words(400))).not.toContain("word-count");
  });

  it("flags more than 5 paragraphs", () => {
    const para = words(40);
    expect(rules(Array(6).fill(para).join("\n\n"))).toContain("paragraphs");
    expect(rules(Array(5).fill(para).join("\n\n"))).not.toContain("paragraphs");
  });

  it("flags banned AI-tell words from the lexicon", () => {
    const found = lintCoverLetter(`${words(250)} I leveraged Kafka.`);
    expect(found).toContainEqual(
      expect.objectContaining({ rule: "banned-word", excerpt: "leveraged" })
    );
  });

  it("flags stock English and German openers", () => {
    expect(rules(`I am writing to apply. ${words(250)}`)).toContain("opener");
    expect(rules(`Hiermit bewerbe ich mich als Dev. ${words(250)}`)).toContain(
      "opener"
    );
    expect(rules(`Your team builds payments. ${words(250)}`)).not.toContain(
      "opener"
    );
  });
});
