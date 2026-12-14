import { describe, expect, it } from "vitest";

import {
  AVAILABLE_TEMPLATES,
  DEFAULT_CUSTOMIZATION,
  resolveCoverLetterId,
  resolveTemplateId,
  SanitizedCustomization,
  TEMPLATE_CATEGORIES,
  validateCustomization,
} from "@/types/customization";

describe("validateCustomization background", () => {
  it.each([
    "none",
    "lines",
    "dots",
    "curves",
    "waves",
    "blobs",
    "mesh",
    "pride",
  ])("accepts %s as a valid background id", (background) => {
    expect(() =>
      validateCustomization({ ...DEFAULT_CUSTOMIZATION, background })
    ).not.toThrow();
  });

  it("rejects an invalid background id", () => {
    expect(() =>
      validateCustomization({
        ...DEFAULT_CUSTOMIZATION,
        background: "not-a-real-background",
      })
    ).toThrow("Invalid background selected.");
  });
});

describe("resolveTemplateId", () => {
  it.each([
    ["ats-clean", "compact-modern"],
    ["euro-sidebar", "tech-sidebar"],
    ["french-elegant", "european-modern"],
  ])("maps retired %s to %s", (legacy, target) => {
    expect(resolveTemplateId(legacy)).toBe(target);
  });

  it("returns live ids unchanged", () => {
    for (const t of AVAILABLE_TEMPLATES) {
      expect(resolveTemplateId(t.id)).toBe(t.id);
    }
  });

  it.each([null, undefined, "", "not-a-template"])(
    "falls back to the default for %s",
    (id) => {
      expect(resolveTemplateId(id)).toBe(DEFAULT_CUSTOMIZATION.template);
    }
  );
});

describe("resolveCoverLetterId", () => {
  it.each([
    ["academic-serif", "business-professional"],
    ["elegant-timeline", "business-professional"],
    ["modern-minimal", "compact-modern"],
    ["bjet-professional", "compact-modern"],
    ["two-tone", "creative-modern"],
    ["euro-sidebar", "tech-sidebar"],
    ["business-professional", "business-professional"],
    ["tech-sidebar", "tech-sidebar"],
  ])("maps %s to %s", (id, target) => {
    expect(resolveCoverLetterId(id)).toBe(target);
  });

  it.each([null, undefined, "", "not-a-template"])(
    "returns null for %s",
    (id) => {
      expect(resolveCoverLetterId(id)).toBeNull();
    }
  );
});

describe("validateCustomization aliases", () => {
  it("rewrites a retired template id in place instead of throwing", () => {
    const c: SanitizedCustomization = {
      ...DEFAULT_CUSTOMIZATION,
      template: "french-elegant",
      coverLetterTemplate: "two-tone",
    };
    expect(() => validateCustomization(c)).not.toThrow();
    expect(c.template).toBe("european-modern");
    expect(c.coverLetterTemplate).toBe("creative-modern");
  });

  it("still rejects an unknown template id", () => {
    expect(() =>
      validateCustomization({ ...DEFAULT_CUSTOMIZATION, template: "nope" })
    ).toThrow("Invalid template selected.");
  });

  it("still rejects an unknown cover-letter id", () => {
    expect(() =>
      validateCustomization({
        ...DEFAULT_CUSTOMIZATION,
        coverLetterTemplate: "nope",
      })
    ).toThrow("Invalid cover letter template selected.");
  });
});

describe("template categories", () => {
  it("every template belongs to a known category", () => {
    const ids = new Set(TEMPLATE_CATEGORIES.map((c) => c.id));
    for (const t of AVAILABLE_TEMPLATES) expect(ids.has(t.category)).toBe(true);
  });
});
