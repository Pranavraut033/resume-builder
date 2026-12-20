import { describe, expect, it } from "vitest";

import { FitCheckSchema } from "./fitCheck";

describe("FitCheckSchema", () => {
  it("parses a valid example", () => {
    const parsed = FitCheckSchema.parse({
      v: 3,
      fit_level: "stretch",
      first_impression:
        "I see a React engineer with four years of experience on page one. The role asks for team leadership and I find none. I would keep reading, but only because the stack matches.",
    });

    expect(parsed.v).toBe(3);
    expect(parsed.fit_level).toBe("stretch");
    expect(parsed.first_impression).toContain("React");
  });

  it("rejects an empty first impression", () => {
    const result = FitCheckSchema.safeParse({
      v: 3,
      fit_level: "strong",
      first_impression: "",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a blob without v", () => {
    const result = FitCheckSchema.safeParse({
      fit_level: "strong",
      first_impression: "Looks good.",
    });

    expect(result.success).toBe(false);
  });

  it("rejects the old v: 2 shape", () => {
    const result = FitCheckSchema.safeParse({
      v: 2,
      fit_level: "strong",
      verdict: "Great fit.",
      knockout_risks: [],
      gaps: [],
      strengths: [{ requirement: "React", evidence: "5 years." }],
    });

    expect(result.success).toBe(false);
  });
});
