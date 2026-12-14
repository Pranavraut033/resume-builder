/**
 * Business Professional – Cover Letter PDF Template
 * Mirrors BusinessProfessionalCoverLetter.tsx: formal header with primary-color
 * name, horizontal rule, contact row, date, body.
 */

import { Document, Page, Text, View } from "@react-pdf/renderer";
import React from "react";

import BackgroundPdf from "@/lib/backgrounds/BackgroundPdf";
import { formatCoverLetterDate } from "@/lib/coverLetterDate";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

import { htmlToPdfNodes } from "../htmlToPdf";
import { ResolvedPDFStyles } from "../resolveStyles";

export interface CoverLetterPDFProps {
  coverLetter: string;
  resume: ResumeJSON;
  jobDetails?: JobDetailsJSON | null;
  styles: ResolvedPDFStyles;
}

export const BusinessProfessionalCoverLetterPDF: React.FC<
  CoverLetterPDFProps
> = ({ coverLetter, resume, jobDetails, styles: s }) => {
  const h = resume.header;
  const today = formatCoverLetterDate(jobDetails, s.dateFormat);

  const contactParts = [
    h.email,
    h.phone,
    h.location,
    h.linkedin,
    h.github,
    h.website,
  ].filter(Boolean);

  return (
    <Document>
      <Page
        size={s.pageFormat}
        style={{
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          color: s.textColor,
          backgroundColor: s.backgroundColor,
          padding: s.marginPt,
        }}
      >
        <BackgroundPdf styles={s} />
        {/* ── Letterhead: centred name, one contact line, hairline rule ── */}
        <View
          style={{
            marginBottom: s.sp(18),
            paddingBottom: s.sp(9),
            borderBottomWidth: 0.5,
            borderBottomColor: s.secondaryColor,
          }}
        >
          <Text
            style={{
              fontSize: s.nameFontSize,
              fontWeight: 700,
              color: s.primaryColor,
              marginBottom: s.sp(3),
              textAlign: "center",
            }}
          >
            {h.name}
          </Text>
          {contactParts.length > 0 && (
            <Text
              style={{
                fontSize: s.smallFontSize,
                color: s.secondaryColor,
                textAlign: "center",
              }}
            >
              {contactParts.join("  ·  ")}
            </Text>
          )}
        </View>

        {/* ── Date ─────────────────────────────────────────── */}
        <Text
          style={{
            fontSize: s.fontSize,
            color: s.secondaryColor,
            marginBottom: s.sp(12),
          }}
        >
          {today}
        </Text>

        {/* ── Body ─────────────────────────────────────────── */}
        {htmlToPdfNodes(coverLetter, s)}
      </Page>
    </Document>
  );
};
