/**
 * Business Professional Cover Letter Template
 * Matches the style of BusinessProfessionalTemplate resume
 */

import React from "react";

import useResolveCustomization from "@/hooks/useResolveCustomization";
import BackgroundSvg from "@/lib/backgrounds/BackgroundSvg";
import { formatCoverLetterDate } from "@/lib/coverLetterDate";
import { getPageDimensions } from "@/lib/pageDimensions";

import { CoverLetterBody } from "./CoverLetterBody";
import { CoverLetterRendererProps } from "./CoverLetterRenderer";

export const BusinessProfessionalCoverLetter: React.FC<
  CoverLetterRendererProps
> = ({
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
        {/* Letterhead: centred name, one contact line, hairline rule */}
        <header
          className="mb-6 border-b-[0.5pt] pb-3 text-center"
          style={{ borderColor: secondaryColor }}
        >
          <h1
            className={`mb-1 ${nameSize} font-bold`}
            style={{ color: primaryColor }}
          >
            {h?.name || "[Your Name]"}
          </h1>
          {contactParts.length > 0 && (
            <div className={metaSize} style={{ color: secondaryColor }}>
              {contactParts.join("  ·  ")}
            </div>
          )}
        </header>

        {/* Date */}
        <div className={`${textSize} mb-4`} style={{ color: secondaryColor }}>
          {today}
        </div>

        {/* Cover Letter Content */}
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
