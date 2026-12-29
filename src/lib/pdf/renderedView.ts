/**
 * What the person reading an application sees when they open Udaan's own PDF:
 * how many pages, what sits on page 1, what was pushed further down, and the
 * text in the order a parser would read it. Used by review (analyze_document /
 * analyze_fit) and the layout lint. Works in Node and in the browser.
 */

export interface RenderedView {
  pages: number;
  /** More pages than `maxPages`. */
  overflows: boolean;
  pageOneText: string;
  laterPagesText: string;
  /** Every page's text in the order pdf.js yields it (what a parser reads). */
  parserOrderText: string;
}

async function loadPdfjs() {
  if (typeof window !== "undefined") {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    if (!pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
        import.meta.url
      ).toString();
    }
    return pdfjs;
  }
  // Node (the MCP process). Two traps:
  // 1. pdf.js prints load-time warnings with console.log, and stdout is the
  //    MCP stdio channel, so send them to stderr while it loads.
  // 2. Without a worker it imports "./pdf.worker.mjs" from disk, which does
  //    not exist beside the bundled server. It first looks at
  //    globalThis.pdfjsWorker, so hand it the bundled worker module there.
  const log = console.log;
  console.log = console.error;
  try {
    const scope = globalThis as { pdfjsWorker?: unknown };
    scope.pdfjsWorker ??= await import(
      // @ts-expect-error pdfjs-dist ships no types for its worker module.
      "pdfjs-dist/legacy/build/pdf.worker.mjs"
    );
    return await import("pdfjs-dist/legacy/build/pdf.mjs");
  } finally {
    console.log = log;
  }
}

export async function describeRenderedPdf(
  bytes: Uint8Array,
  maxPages = 1
): Promise<RenderedView> {
  const { getDocument } = await loadPdfjs();
  // pdf.js takes ownership of the buffer it is given, so hand it a copy.
  // verbosity 0: pdf.js warnings go to stdout via console.log, which would
  // corrupt the MCP stdio channel.
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const texts: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      texts.push(
        content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ")
          .replace(/\s+/g, " ")
          .trim()
      );
    }
    return {
      pages: pdf.numPages,
      overflows: pdf.numPages > maxPages,
      pageOneText: texts[0] ?? "",
      laterPagesText: texts.slice(1).join(" "),
      parserOrderText: texts.join(" "),
    };
  } finally {
    await pdf.destroy();
  }
}

/** The text of an uploaded PDF, with its line breaks. Empty for a scan. */
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const { getDocument } = await loadPdfjs();
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(
        content.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : "") : ""
          )
          .join("")
      );
    }
    return pages.join("\n\n").trim();
  } finally {
    await pdf.destroy();
  }
}
