// @vitest-environment node
import { describe, expect, it } from "vitest";

import { describeRenderedPdf } from "@/lib/pdf/renderedView";
import { lintResume } from "@/lib/proofread/lint";
import { renderResumePdf } from "@/mcp/render";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";

import { fixture } from "../pdf/parityFixture";

const SUMMARY_START = "Engineer with 9 years building";
const LATEST_ROLE = "Staff Software Engineer, Platform Infrastructure";

// What page one shows when everything is on it (wrapped, so words break lines).
const FULL_PAGE_ONE = `Alexandra Montgomery-Whitfield ${SUMMARY_START} high-throughput data platforms. Acme ${LATEST_ROLE.replace(", ", ",\n")}`;

const layoutFindings = (rendered: Parameters<typeof lintResume>[1]) =>
  lintResume(fixture, rendered).filter(
    (finding) => finding.original === "" && finding.suggestion === ""
  );

describe("layout lint", () => {
  it("adds nothing without a rendered view", () => {
    expect(layoutFindings({})).toEqual([]);
  });

  it("reports nothing for a one-page PDF that really contains both anchors", async () => {
    const { bytes } = await renderResumePdf(fixture, {
      ...DEFAULT_CUSTOMIZATION,
      fontFamily: "Helvetica",
    });
    const view = await describeRenderedPdf(bytes, 10);
    expect(layoutFindings({ rendered: view })).toEqual([]);
  }, 30_000);

  it("reports an overflow, as a warning with no fix", () => {
    const found = layoutFindings({
      rendered: { pages: 2, overflows: true, pageOneText: FULL_PAGE_ONE },
    });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      why: "Runs onto page 2; the reader may stop at page 1",
      severity: "warning",
      source: "lint",
      original: "",
      suggestion: "",
    });
  });

  it("reports a summary that is not on page one", () => {
    const found = layoutFindings({
      rendered: {
        pages: 2,
        overflows: true,
        pageOneText: `Alexandra ${LATEST_ROLE}`,
      },
    });
    expect(found.map((f) => f.why)).toContain("The summary is not on page 1");
    expect(found.map((f) => f.why)).not.toContain(
      "The most recent role is not on page 1"
    );
  });

  it("reports a most recent role that is not on page one", () => {
    const found = layoutFindings({
      rendered: {
        pages: 2,
        overflows: true,
        pageOneText: `Alexandra ${SUMMARY_START} high-throughput data platforms`,
      },
    });
    expect(found.map((f) => f.why)).toContain(
      "The most recent role is not on page 1"
    );
    expect(found.map((f) => f.why)).not.toContain(
      "The summary is not on page 1"
    );
  });

  it("matches anchors despite line wraps and case", () => {
    expect(
      layoutFindings({
        rendered: {
          pages: 1,
          overflows: false,
          pageOneText: FULL_PAGE_ONE.toUpperCase(),
        },
      })
    ).toEqual([]);
  });

  it("does not guess when page one has no text at all", () => {
    expect(
      layoutFindings({
        rendered: { pages: 1, overflows: false, pageOneText: "" },
      })
    ).toEqual([]);
  });

  it("emits advice-only findings (no quoted text, no suggestion)", () => {
    const found = layoutFindings({
      rendered: { pages: 3, overflows: true, pageOneText: "Alexandra" },
    });
    expect(found.length).toBe(3);
    for (const f of found) {
      expect(f.original).toBe("");
      expect(f.suggestion).toBe("");
    }
  });
});
