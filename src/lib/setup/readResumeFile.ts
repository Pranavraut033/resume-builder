import { createLogger } from "@/lib/logger";
import { extractPdfText } from "@/lib/pdf/renderedView";

const logger = createLogger("readResumeFile");

const MAX_BYTES = 10 * 1024 * 1024;
export const MIN_TEXT = 50;

/** Text of a resume file. Throws an Error whose message is shown to the user. */
export async function readResumeFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (/\.(docx?|odt|pages|rtf)$/.test(name)) {
    throw new Error(
      "Udaan can't read this file type. Save it as a PDF, or paste the text."
    );
  }
  if (file.size > MAX_BYTES) {
    throw new Error("This file is over 10 MB. Paste the text instead.");
  }
  let text: string;
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    try {
      text = await extractPdfText(new Uint8Array(await file.arrayBuffer()));
    } catch (err) {
      logger.error("Reading the PDF failed", { err });
      throw new Error(
        "Udaan couldn't open this PDF. It may be damaged or locked. Paste the text instead."
      );
    }
    if (text.length < MIN_TEXT) {
      throw new Error(
        "This PDF has no text Udaan can read. It is probably a scan. Paste the text instead."
      );
    }
    return text;
  }
  if (/\.(txt|md)$/.test(name)) {
    text = (await file.text()).trim();
    if (text.length >= MIN_TEXT) return text;
    throw new Error("This file is almost empty. Paste the text instead.");
  }
  throw new Error("Choose a PDF, or paste the text.");
}
