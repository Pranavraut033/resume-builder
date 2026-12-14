/**
 * Tech Sidebar – Cover Letter PDF Template
 * Mirrors TechSidebarCoverLetter.tsx: solid full-height sidebar (name,
 * headline, contact details, date) beside the letter body.
 */

import { Document, Page, Text, View } from "@react-pdf/renderer";
import React from "react";

import BackgroundPdf from "@/lib/backgrounds/BackgroundPdf";
import { formatCoverLetterDate } from "@/lib/coverLetterDate";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

import { htmlToPdfNodes } from "../htmlToPdf";
import { fitLabel, getPagePt, ResolvedPDFStyles } from "../resolveStyles";

export interface CoverLetterPDFProps {
  coverLetter: string;
  resume: ResumeJSON;
  jobDetails?: JobDetailsJSON | null;
  styles: ResolvedPDFStyles;
}

export const TechSidebarCoverLetterPDF: React.FC<CoverLetterPDFProps> = ({
  coverLetter,
  resume,
  jobDetails,
  styles: s,
}) => {
  const h = resume.header;
  const today = formatCoverLetterDate(jobDetails, s.dateFormat);

  const { w: pagePtW, h: pagePtH } = getPagePt(s.pageFormat);
  const SIDEBAR = 0.32;
  // Sidebar padding is sp(18) each side (below).
  const sidebarTextWidth = pagePtW * SIDEBAR - 2 * s.sp(18);
  const label = {
    fontSize: s.smallFontSize,
    fontWeight: 600,
    color: "rgba(255,255,255,0.7)",
    textTransform: "uppercase" as const,
    letterSpacing: 0.4,
  };

  const contactItems = [
    h.email && { label: "Email", value: h.email },
    h.phone && { label: "Phone", value: h.phone },
    h.location && { label: "Location", value: h.location },
    h.linkedin && { label: "LinkedIn", value: h.linkedin },
    h.github && { label: "GitHub", value: h.github },
    h.website && { label: "Website", value: h.website },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <Document>
      <Page
        size={s.pageFormat}
        style={{
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          color: s.textColor,
          backgroundColor: s.backgroundColor,
          flexDirection: "row",
          // Margin on every page; the sidebar fill is a fixed layer below.
          paddingTop: s.marginPt,
          paddingBottom: s.marginPt,
        }}
      >
        <BackgroundPdf styles={s} />
        {/* Sidebar fill, painted full page height as a fixed layer so it
            reaches the page bottom and repeats on page 2 (same pattern as
            `BackgroundPdf` / `PDFTemplateEngine`'s `sidebarFillView`). */}
        <View
          fixed
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: pagePtW * SIDEBAR,
            height: pagePtH,
            backgroundColor: s.primaryColor,
          }}
        />

        {/* ── Sidebar ───────────────────────────────────────── */}
        <View
          style={{
            width: `${SIDEBAR * 100}%`,
            paddingHorizontal: s.sp(18),
            color: "#ffffff",
          }}
        >
          <Text style={{ fontSize: s.nameFontSize, fontWeight: 700 }}>
            {h.name}
          </Text>
          {h.headline ? (
            <Text
              style={{
                fontSize: s.smallFontSize,
                color: "rgba(255,255,255,0.8)",
                marginTop: s.sp(3),
              }}
            >
              {h.headline}
            </Text>
          ) : null}
          <View
            style={{
              height: 0.75,
              width: 24,
              backgroundColor: "rgba(255,255,255,0.5)",
              marginVertical: s.sp(9),
            }}
          />
          {contactItems.map((item, i) => (
            <View key={i} style={{ marginBottom: s.sp(4.5) }}>
              <Text style={label}>{item.label}</Text>
              <Text style={{ fontSize: s.smallFontSize }}>
                {fitLabel(item.value, sidebarTextWidth, s.smallFontSize)}
              </Text>
            </View>
          ))}
          <View style={{ marginTop: s.sp(4.5) }}>
            <Text style={label}>Date</Text>
            <Text style={{ fontSize: s.smallFontSize }}>{today}</Text>
          </View>
        </View>

        {/* ── Letter body ───────────────────────────────────── */}
        <View style={{ flex: 1, paddingHorizontal: s.marginPt }}>
          {htmlToPdfNodes(coverLetter, s)}
        </View>
      </Page>
    </Document>
  );
};
