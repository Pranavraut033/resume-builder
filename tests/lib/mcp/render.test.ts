// @vitest-environment node
// Runs in plain Node on purpose: under jsdom `ensureDom()` returns early and
// linkedom (what the MCP process really uses) would never be exercised.
import { describe, expect, it } from "vitest";

import { renderResumePdf } from "@/mcp/render";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";

import { fixture } from "../pdf/parityFixture";

describe("renderResumePdf in plain Node", () => {
  it("keeps rich-text fields and reports the page count", async () => {
    const { bytes, pages } = await renderResumePdf(fixture, {
      ...DEFAULT_CUSTOMIZATION,
      // ponytail: a built-in PDF font, so the test needs no network.
      fontFamily: "Helvetica",
    });
    expect(pages).toBeGreaterThanOrEqual(1);

    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await getDocument({ data: bytes.slice() }).promise;
    expect(pdf.numPages).toBe(pages);
    let text = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      text += content.items.map((it) => ("str" in it ? it.str : "")).join(" ");
    }
    const flat = text.replace(/\s+/g, " ");
    // Both only reach the page through HTML parsing.
    expect(flat).toContain("high-throughput data platforms");
    expect(flat).toContain("2.4M events/day");
  }, 30_000);
});
