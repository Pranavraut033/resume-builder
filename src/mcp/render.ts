/**
 * Renders a job's resume / cover letter to PDF bytes in plain Node, for
 * `export_pdf` and the `pageFit` readout. Reuses the app's own
 * `buildResumePdfBlob` / `buildCoverLetterPdfBlob`, which need a DOM-ish
 * `DOMParser` and `Node` global (src/lib/pdf/htmlToPdf.tsx, src/lib/htmlUtils.ts).
 */
import type { SanitizedCustomization } from "@/types/customization";
import type { JobDetailsJSON, ResumeJSON } from "@/types/resume";

export interface RenderedPdf {
  bytes: Uint8Array;
  pages: number;
  fontFallback: boolean;
}

// linkedom supplies the two DOM globals the HTML-to-PDF walker reads. Loaded
// lazily so the MCP server starts without it.
async function ensureDom(): Promise<void> {
  if (
    typeof globalThis.DOMParser !== "undefined" &&
    typeof globalThis.Node !== "undefined"
  ) {
    return;
  }
  const { parseHTML } = await import("linkedom");
  const dom = parseHTML("") as unknown as {
    DOMParser: typeof DOMParser;
    Node: typeof Node;
  };
  // linkedom does not wrap a bare fragment in <body> the way a browser does
  // (`<p>x</p>` parses to an empty body), so every rich-text field would
  // render blank. Wrap it first.
  globalThis.DOMParser = class extends dom.DOMParser {
    parseFromString(html: string, type: DOMParserSupportedType) {
      return super.parseFromString(
        /<body[\s>]/i.test(html)
          ? html
          : `<!doctype html><html><body>${html}</body></html>`,
        type
      );
    }
  };
  globalThis.Node = dom.Node;
}

const STANDARD_FONT = /^(Helvetica|Times|Courier|Symbol|ZapfDingbats)/;

/** Page count and font-fallback flag from raw PDF bytes (pdfkit writes plain, uncompressed object dictionaries). */
export function inspectPdf(
  bytes: Uint8Array,
  requestedFamily: string
): { pages: number; fontFallback: boolean } {
  const text = Buffer.from(bytes).toString("latin1");
  // `/Type /Page` objects only: `/Type /Pages` is the page tree.
  const pages = (text.match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length;
  const fonts = [...text.matchAll(/\/BaseFont\s*\/([^\s/>\]]+)/g)].map((m) =>
    m[1].replace(/^[A-Z]{6}\+/, "")
  );
  const embedded = fonts.some((name) => !STANDARD_FONT.test(name));
  return {
    pages,
    fontFallback: !STANDARD_FONT.test(requestedFamily) && !embedded,
  };
}

async function toRendered(
  blob: Blob,
  customization: SanitizedCustomization
): Promise<RenderedPdf> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { bytes, ...inspectPdf(bytes, customization.fontFamily) };
}

export async function renderResumePdf(
  resume: ResumeJSON,
  customization: SanitizedCustomization
): Promise<RenderedPdf> {
  await ensureDom();
  const { buildResumePdfBlob } = await import("@/lib/pdfExport");
  try {
    return await toRendered(
      await buildResumePdfBlob(resume, customization),
      customization
    );
  } catch (err) {
    // Web fonts come from a CDN. Offline, render with a built-in PDF font
    // rather than fail the export; `fontFallback` tells the caller.
    if (STANDARD_FONT.test(customization.fontFamily)) throw err;
    const fallback = { ...customization, fontFamily: "Helvetica" };
    const rendered = await toRendered(
      await buildResumePdfBlob(resume, fallback),
      fallback
    );
    return { ...rendered, fontFallback: true };
  }
}

export async function renderCoverLetterPdf(
  coverLetter: string,
  resume: ResumeJSON,
  customization: SanitizedCustomization,
  jobDetails?: JobDetailsJSON | null
): Promise<RenderedPdf> {
  await ensureDom();
  const { buildCoverLetterPdfBlob } = await import("@/lib/pdfExport");
  return toRendered(
    await buildCoverLetterPdfBlob(
      coverLetter,
      resume,
      customization,
      jobDetails
    ),
    customization
  );
}

// Re-exported so scripts/mcp-render-smoke.mjs proves the bundled pdf.js works.
export { describeRenderedPdf } from "@/lib/pdf/renderedView";
