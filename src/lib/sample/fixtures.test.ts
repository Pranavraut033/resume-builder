import { describe, expect, it } from "vitest";

import { DocumentAnalysisSchema } from "@/types/documentAnalysis";
import { FitCheckSchema } from "@/types/fitCheck";
import { JobDetailsSchema, ResumeSchema } from "@/types/resume";

import {
  SAMPLE_BASE_PROFILE,
  SAMPLE_COVER_LETTER,
  SAMPLE_DEEP_ANALYSIS,
  SAMPLE_FIT_CHECK,
  SAMPLE_JOB_DETAILS,
  SAMPLE_TAILORED_RESUME,
} from "./fixtures";

/** Resolves a JSON Pointer like /experience/0/achievements/2 to its string leaf. */
function leafAt(root: unknown, path: string): unknown {
  return path
    .split("/")
    .slice(1)
    .reduce<unknown>(
      (node, key) => (node as Record<string, unknown>)?.[key],
      root
    );
}

describe("sample fixtures", () => {
  it("parse with their real schemas", () => {
    expect(() => ResumeSchema.parse(SAMPLE_BASE_PROFILE)).not.toThrow();
    expect(() => ResumeSchema.parse(SAMPLE_TAILORED_RESUME)).not.toThrow();
    expect(() => JobDetailsSchema.parse(SAMPLE_JOB_DETAILS)).not.toThrow();
    expect(() => FitCheckSchema.parse(SAMPLE_FIT_CHECK)).not.toThrow();
    expect(() =>
      DocumentAnalysisSchema.parse(SAMPLE_DEEP_ANALYSIS)
    ).not.toThrow();
    expect(SAMPLE_COVER_LETTER.length).toBeGreaterThan(0);
  });

  it("tailored resume differs from the base profile", () => {
    expect(SAMPLE_TAILORED_RESUME).not.toEqual(SAMPLE_BASE_PROFILE);
    expect(SAMPLE_TAILORED_RESUME.skills.map((s) => s.name)).not.toEqual(
      SAMPLE_BASE_PROFILE.skills.map((s) => s.name)
    );
    expect(SAMPLE_TAILORED_RESUME.projects).toHaveLength(2);
  });

  it("deep analysis quotes the tailored resume verbatim", () => {
    for (const f of SAMPLE_DEEP_ANALYSIS.findings) {
      expect(String(leafAt(SAMPLE_TAILORED_RESUME, f.path))).toContain(
        f.original
      );
      expect(f.suggestion).not.toBe(f.original);
    }
  });
});
