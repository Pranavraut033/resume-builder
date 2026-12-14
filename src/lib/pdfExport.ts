import React from "react";

import { TEMPLATE_CONFIG } from "@/components/job-v2/engine/templates";
import {
  CoverLetterTemplateType,
  resolveCoverLetterTemplate,
  resolveTemplateId,
  SanitizedCustomization,
} from "@/types/customization";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

import { PDFTemplateEngine } from "./pdf/PDFTemplateEngine";
import {
  ResolvedPDFStyles,
  resolvePDFCustomization,
} from "./pdf/resolveStyles";
import { BusinessProfessionalCoverLetterPDF } from "./pdf/templates/BusinessProfessionalCoverLetterPDF";
import { CompactModernCoverLetterPDF } from "./pdf/templates/CompactModernCoverLetterPDF";
import { CreativeModernCoverLetterPDF } from "./pdf/templates/CreativeModernCoverLetterPDF";
import { TechSidebarCoverLetterPDF } from "./pdf/templates/TechSidebarCoverLetterPDF";

/**
 * True for react-pdf's font-store `Error` when a `fontFamily` string was
 * used in a style without ever being passed through `registerPDFFont()`
 * (e.g. a hardcoded literal) — its message reads
 * `Font family not registered: <name>`. Distinct from the `RangeError`
 * fontkit throws for a font that registered but failed to fetch/parse.
 */
function isUnregisteredFontError(err: unknown): boolean {
  return err instanceof Error && /not registered/i.test(err.message);
}

// Exported so tests can iterate every registered cover-letter template
// without hardcoding a second copy of this list — see
// tests/lib/pdf/backgroundFullBleed.test.ts.
export const COVER_LETTER_TEMPLATE_MAP: Record<
  CoverLetterTemplateType,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  React.ComponentType<any>
> = {
  "business-professional": BusinessProfessionalCoverLetterPDF,
  "compact-modern": CompactModernCoverLetterPDF,
  "tech-sidebar": TechSidebarCoverLetterPDF,
  "creative-modern": CreativeModernCoverLetterPDF,
};

/**
 * Generates a template-specific vector PDF via @react-pdf/renderer and triggers
 * a browser download. Must be called from a client context (browser / Tauri).
 *
 * Retired/unknown template ids resolve through `resolveTemplateId` first.
 */
export async function buildResumePdfBlob(
  resume: ResumeJSON,
  customization: SanitizedCustomization
): Promise<Blob> {
  // Dynamic import keeps the heavy react-pdf bundle out of the server bundle
  const { pdf } = await import("@react-pdf/renderer");

  const styles = resolvePDFCustomization(customization);
  const config =
    TEMPLATE_CONFIG[resolveTemplateId(customization.template)] ??
    TEMPLATE_CONFIG["modern-minimal"]!;

  const renderBlob = (pdfStyles: ResolvedPDFStyles): Promise<Blob> => {
    // PDFTemplateEngine renders its own <Document>; pdf() wants that type.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const el: any = React.createElement(PDFTemplateEngine, {
      resume,
      styles: pdfStyles,
      config,
    });
    return pdf(el).toBlob();
  };

  let blob: Blob;
  try {
    blob = await renderBlob(styles);
  } catch (err) {
    if (err instanceof RangeError || isUnregisteredFontError(err)) {
      // A RangeError from fontkit means the registered font URL failed to load
      // or contains a glyph outside the loaded subset. An "Font family not
      // registered" Error comes from react-pdf's font store rejecting a
      // fontFamily string that was never passed through registerPDFFont()
      // (e.g. a hardcoded literal). Either way, retry with the built-in
      // Helvetica which needs no network fetch and no registration.
      blob = await renderBlob({ ...styles, fontFamily: "Helvetica" });
    } else {
      throw err;
    }
  }

  return blob;
}

/** Triggers a browser download of `blob` as `filename`. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function generateResumePDF(
  resume: ResumeJSON,
  customization: SanitizedCustomization,
  filename: string
): Promise<void> {
  downloadBlob(await buildResumePdfBlob(resume, customization), filename);
}

/**
 * Generates a template-specific vector PDF for a cover letter via
 * @react-pdf/renderer and triggers a browser download. Uses the same
 * template key as the resume export so the cover letter matches the
 * selected visual theme. RTE HTML is preserved (bold, italic, lists, etc.)
 * via the htmlToPdfNodes renderer — no content is stripped to plain text.
 *
 * Must be called from a client context (browser / Tauri).
 */
export async function buildCoverLetterPdfBlob(
  coverLetter: string,
  resume: ResumeJSON,
  customization: SanitizedCustomization,
  jobDetails?: JobDetailsJSON | null
): Promise<Blob> {
  const { pdf } = await import("@react-pdf/renderer");

  const styles = resolvePDFCustomization(customization, { fit: false });
  // Same resolution as CoverLetterRenderer.tsx.
  const TemplateComponent =
    COVER_LETTER_TEMPLATE_MAP[resolveCoverLetterTemplate(customization)];

  const renderBlob = (pdfStyles: ResolvedPDFStyles): Promise<Blob> => {
    const el = React.createElement(TemplateComponent, {
      coverLetter,
      resume,
      jobDetails,
      styles: pdfStyles,
    });
    return pdf(el).toBlob();
  };

  let blob: Blob;
  try {
    blob = await renderBlob(styles);
  } catch (err) {
    if (err instanceof RangeError || isUnregisteredFontError(err)) {
      blob = await renderBlob({ ...styles, fontFamily: "Helvetica" });
    } else {
      throw err;
    }
  }

  return blob;
}

export async function generateCoverLetterPDF(
  coverLetter: string,
  resume: ResumeJSON,
  customization: SanitizedCustomization,
  filename: string,
  jobDetails?: JobDetailsJSON | null
): Promise<void> {
  downloadBlob(
    await buildCoverLetterPdfBlob(
      coverLetter,
      resume,
      customization,
      jobDetails
    ),
    filename
  );
}
