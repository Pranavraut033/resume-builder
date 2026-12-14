/**
 * Compact Modern Cover Letter Template
 * Matches the style of CompactModernTemplate resume — dense, ATS-friendly.
 */

import React from "react";

import useResolveCustomization from "@/hooks/useResolveCustomization";
import BackgroundSvg from "@/lib/backgrounds/BackgroundSvg";
import { formatCoverLetterDate } from "@/lib/coverLetterDate";
import { getPageDimensions } from "@/lib/pageDimensions";

import { CoverLetterBody } from "./CoverLetterBody";

import type { CoverLetterRendererProps } from "./CoverLetterRenderer";

export const CompactModernCoverLetter: React.FC<CoverLetterRendererProps> = ({
  coverLetter,
  resume,
  customization,
  jobDetails,
  editable,
  onChange,
}) => {
  const {
    primaryColor,
    secondaryColor,
    accentColor: _,
    textColor,
    backgroundColor,
    textSize,
    metaSize,
    nameSize,
    fontFamily,
    dateFormat,
    marginClass,
    spaceClass,
    lineHeight,
    background,
    colorsTuple,
  } = useResolveCustomization(customization);
  const today = formatCoverLetterDate(jobDetails, dateFormat);
  const { widthPx, heightPx } = getPageDimensions(
    customization.pageFormat,
    customization.marginSize
  );

  const h = resume?.header;
  const contactParts = [
    h?.email,
    h?.phone,
    h?.location,
    h?.linkedin,
    h?.github,
    h?.website,
  ].filter(Boolean);

  return (
    <div
      className={`cover-letter-content relative ${marginClass} ${spaceClass}`}
      style={{
        fontFamily: fontFamily,
        color: textColor,
        backgroundColor: backgroundColor,
      }}
    >
      <BackgroundSvg
        background={background}
        colors={colorsTuple}
        width={widthPx}
        height={heightPx}
      />
      <div className="relative z-1">
        {/* Letterhead: name left, contacts right on the same line */}
        <header
          className="mb-4 flex items-end justify-between gap-4 border-b-[0.75pt] pb-1.5"
          style={{ borderColor: secondaryColor }}
        >
          <h1
            className={`shrink-0 ${nameSize} leading-tight font-bold`}
            style={{ color: primaryColor }}
          >
            {h?.name || "[Your Name]"}
          </h1>
          {contactParts.length > 0 && (
            <div
              className={`${metaSize} max-w-[60%] text-right`}
              style={{ color: secondaryColor }}
            >
              {contactParts.join("  |  ")}
            </div>
          )}
        </header>

        {/* Date */}
        <div className={`${textSize} mb-3`} style={{ color: secondaryColor }}>
          {today}
        </div>

        <CoverLetterBody
          content={coverLetter}
          editable={editable}
          onChange={onChange}
          className={`${textSize} ${lineHeight}`}
        />
      </div>
    </div>
  );
};
