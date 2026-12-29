import { describe, expect, it } from "vitest";

import {
  SAMPLE_BASE_PROFILE,
  SAMPLE_TAILORED_RESUME,
} from "@/lib/sample/fixtures";

import {
  EXAMPLE_ALL,
  EXAMPLE_JOBS,
  MAX_STRIPS,
  stripsFromResume,
  stripsFromText,
} from "./resumeStrips";

describe("resume strips", () => {
  it("leaves name, contact and headings out of raw text", () => {
    const strips = stripsFromText(
      "ROBIN FALK\nrobin@falk.test | +49 30 5550142\nWork Experience\n• Built the booking calendar\nBuilt the booking calendar\n2018-09 - 2021-03 Studio Lindgruen\nSkills:\nCSS",
      "Robin"
    );
    expect(strips.map((s) => s.title)).toEqual([
      "Built the booking calendar",
      "2018-09 - 2021-03 Studio Lindgruen",
    ]);
  });

  it("keeps a resume's own order and stays short", () => {
    const strips = stripsFromResume(SAMPLE_TAILORED_RESUME);
    expect(strips.length).toBeLessThanOrEqual(MAX_STRIPS);
    expect(strips[0].title).toBe("Frontend Developer, Spreewerk Digital GmbH");
    expect(new Set(strips.map((s) => s.id)).size).toBe(strips.length);
  });

  it("strips markup and copes with an empty resume", () => {
    const empty = {
      ...SAMPLE_BASE_PROFILE,
      experience: [],
      projects: [],
      skills: [],
      education: [],
      languages: [],
    };
    expect(stripsFromResume(empty)).toEqual([]);
    const [first] = stripsFromResume({
      ...empty,
      projects: [
        {
          ...SAMPLE_BASE_PROFILE.projects[0],
          description: "<p>Reports <b>broken</b> lanes</p>",
        },
      ],
    });
    expect(first.detail).toBe("Reports broken lanes");
  });

  it("only uses lines of the example that are on the full page", () => {
    const all = new Set(EXAMPLE_ALL.map((s) => s.id));
    for (const job of Object.values(EXAMPLE_JOBS))
      expect(job.strips.every((s) => all.has(s.id))).toBe(true);
  });
});
