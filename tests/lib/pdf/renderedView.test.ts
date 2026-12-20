// @vitest-environment node
// Plain Node on purpose: the MCP server renders and reads PDFs here, with no DOM.
import { describe, expect, it } from "vitest";

import { describeRenderedPdf } from "@/lib/pdf/renderedView";
import { renderResumePdf } from "@/mcp/render";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";

import { fixture } from "./parityFixture";

describe("describeRenderedPdf", () => {
  it("reads page one of Udaan's own PDF", async () => {
    const { bytes, pages } = await renderResumePdf(fixture, {
      ...DEFAULT_CUSTOMIZATION,
      // ponytail: a built-in PDF font, so the test needs no network.
      fontFamily: "Helvetica",
    });

    const view = await describeRenderedPdf(bytes, pages);
    expect(view.pages).toBe(pages);
    expect(view.overflows).toBe(false);
    expect(view.pageOneText).toContain("high-throughput data platforms");
    expect(view.parserOrderText).toContain("high-throughput data platforms");

    // The same PDF counts as overflowing once fewer pages are allowed.
    expect((await describeRenderedPdf(bytes, pages - 1)).overflows).toBe(true);
  }, 30_000);
});
