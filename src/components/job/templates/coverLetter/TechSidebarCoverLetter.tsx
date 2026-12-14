/**
 * Tech Sidebar Cover Letter Template
 * Adapted from TechSidebarTemplate resume
 * Solid full-height sidebar (name, headline, contact details, date) beside
 * the letter body.
 */

import React from "react";

import useResolveCustomization from "@/hooks/useResolveCustomization";
import BackgroundSvg from "@/lib/backgrounds/BackgroundSvg";
import { formatCoverLetterDate } from "@/lib/coverLetterDate";
import { getPageDimensions } from "@/lib/pageDimensions";

import { CoverLetterBody } from "./CoverLetterBody";
import { CoverLetterRendererProps } from "./CoverLetterRenderer";

export const TechSidebarCoverLetter: React.FC<CoverLetterRendererProps> = ({
  coverLetter,
  resume,
  customization,
  jobDetails,
  editable,
  onChange,
}) => {
  const {
    primaryColor,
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
  const contactItems = [
    { label: "Email", value: h?.email },
    { label: "Phone", value: h?.phone },
    { label: "Location", value: h?.location },
    { label: "LinkedIn", value: h?.linkedin, link: true },
    { label: "GitHub", value: h?.github, link: true },
    { label: "Website", value: h?.website, link: true },
  ].filter((item) => item.value);

  return (
    <div
      className={`cover-letter-content relative flex h-full overflow-hidden ${spaceClass}`}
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
      {/* Solid sidebar */}
      <aside
        className={`relative z-1 w-[32%] shrink-0 ${marginClass} px-6 text-white`}
        style={{ backgroundColor: primaryColor }}
      >
        <h1 className={`${nameSize} leading-tight font-bold`}>
          {h?.name || "[Your Name]"}
        </h1>
        {h?.headline && (
          <p className={`${metaSize} mt-1 text-white/80`}>{h.headline}</p>
        )}
        <div className="mt-3 mb-3 h-px w-8 bg-white/50" />
        <dl className="space-y-1.5">
          {contactItems.map((item) => (
            <div key={item.label}>
              <dt
                className={`${metaSize} font-semibold tracking-wide text-white/70 uppercase`}
              >
                {item.label}
              </dt>
              <dd className={`${metaSize} break-all`}>
                {item.link ? (
                  <a href={item.value ?? undefined} className="hover:underline">
                    {item.value}
                  </a>
                ) : (
                  item.value
                )}
              </dd>
            </div>
          ))}
          <div className="pt-1.5">
            <dt
              className={`${metaSize} font-semibold tracking-wide text-white/70 uppercase`}
            >
              Date
            </dt>
            <dd className={metaSize}>{today}</dd>
          </div>
        </dl>
      </aside>

      {/* Letter body */}
      <div className={`relative z-1 min-w-0 flex-1 ${marginClass}`}>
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
