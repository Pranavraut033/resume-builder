import {
  Defs,
  Document,
  Image,
  LinearGradient,
  Link,
  Page,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import React, { memo } from "react";

import { buildSections } from "@/components/job-v2/engine/buildSections";
import { photoRadius } from "@/components/job-v2/engine/photoFrame";
import { resolveTemplateConfig } from "@/components/job-v2/engine/templates";
import {
  ResolvedTemplateConfig,
  TemplateConfig,
} from "@/components/job-v2/engine/types";
import BackgroundPdf from "@/lib/backgrounds/BackgroundPdf";
import { urlLabel, withProtocol } from "@/lib/urlLabel";
import { HeadingStyle } from "@/types/customization";
import { ResumeJSON, getSectionLayout } from "@/types/resume";

import { registerPDFFont } from "./fonts";
import {
  borderTint,
  fitLabel,
  getPagePt,
  ResolvedPDFStyles,
  withAlpha,
} from "./resolveStyles";
import { PDF_SECTION_REGISTRY } from "./sections";
import { PDFTemplateProps } from "./templates/ModernMinimalPDF";
import { SectionGroup } from "./templates/shared/SectionGroup";

// "Georgia" resolves to the embedded, Georgia-metric Gelasio (registry.ts
// `LEGACY_FONT_MAP`), the same face the DOM's serif headings get. Never pass
// the literal "Georgia" as a fontFamily: it isn't registered with react-pdf.
const SERIF_HEADING_FONT_FAMILY = registerPDFFont("Georgia");

/**
 * Contact items as separate wrapping `Text`/`Link` children (separated by
 * " • ") so long URLs wrap inside narrow boxes instead of overflowing.
 */
function ContactLine({
  header,
  color,
  fontSize,
  lineHeight,
  centered,
  width,
  stacked,
}: {
  header: ResumeJSON["header"];
  color: string;
  fontSize: number;
  /** Unitless ratio, same as the body text (the DOM contact row inherits it). */
  lineHeight: number;
  centered?: boolean;
  /** Available width in pt; URL labels longer than this are shortened. */
  width: number;
  /** One item per line, no "•" separators (the "split" header's block). */
  stacked?: boolean;
}) {
  const items: { label: string; href?: string }[] = [
    header.email
      ? { label: header.email, href: `mailto:${header.email}` }
      : null,
    header.phone ? { label: header.phone } : null,
    header.location ? { label: header.location } : null,
    header.linkedin
      ? {
          label: urlLabel(header.linkedin),
          href: withProtocol(header.linkedin),
        }
      : null,
    header.github
      ? {
          label: urlLabel(header.github),
          href: withProtocol(header.github),
        }
      : null,
    header.website
      ? {
          label: urlLabel(header.website),
          href: withProtocol(header.website),
        }
      : null,
    header.workAuthorization ? { label: header.workAuthorization } : null,
    header.nationality ? { label: header.nationality } : null,
    header.dateOfBirth ? { label: header.dateOfBirth } : null,
  ].filter((i): i is { label: string; href?: string } => i !== null);

  const textStyle = { fontSize, lineHeight, color, maxWidth: "100%" } as const;
  if (stacked) {
    // Plain text wraps at spaces; only links/emails (unbreakable) are
    // shortened when wider than the block.
    return (
      <View style={{ alignSelf: "stretch", flexDirection: "column" }}>
        {items.map((item, i) =>
          item.href ? (
            <Link
              key={i}
              src={item.href}
              style={{ ...textStyle, textDecoration: "none" }}
            >
              {fitLabel(item.label, width, fontSize)}
            </Link>
          ) : (
            <Text key={i} style={textStyle}>
              {item.label}
            </Text>
          )
        )}
      </View>
    );
  }
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        // Full width even inside an `alignItems: "center"` parent: a
        // shrink-to-fit wrapping row is laid out at its unwrapped width,
        // which overflows and breaks react-pdf's page-fit maths (pushed
        // elegant-timeline's whole first section to page 2).
        alignSelf: "stretch",
        justifyContent: centered ? "center" : "flex-start",
      }}
    >
      {items.map((item, i) => (
        <React.Fragment key={i}>
          {i > 0 ? (
            <Text style={{ ...textStyle, marginHorizontal: fontSize * 0.4 }}>
              •
            </Text>
          ) : null}
          {item.href ? (
            <Link
              src={item.href}
              style={{ ...textStyle, textDecoration: "none" }}
            >
              {fitLabel(item.label, width, fontSize)}
            </Link>
          ) : (
            <Text style={textStyle}>{item.label}</Text>
          )}
        </React.Fragment>
      ))}
    </View>
  );
}

/**
 * `header: "photo-right"` details: right-aligned meta-size labels in a fixed
 * 56pt column, body-size values, a row only when the field has a value.
 * Mirror: `detailsTableNode` in TemplateEngine.tsx.
 */
function DetailsTable({
  header,
  s,
  width,
}: {
  header: ResumeJSON["header"];
  s: ResolvedPDFStyles;
  /** Available width for a value, in pt; long URL labels are shortened. */
  width: number;
}) {
  const url = (v: string) => ({
    label: urlLabel(v),
    href: withProtocol(v),
  });
  const rows: [string, { label: string; href?: string } | null][] = [
    [
      "Email",
      header.email
        ? { label: header.email, href: `mailto:${header.email}` }
        : null,
    ],
    ["Phone", header.phone ? { label: header.phone } : null],
    ["Location", header.location ? { label: header.location } : null],
    ["Website", header.website ? url(header.website) : null],
    ["LinkedIn", header.linkedin ? url(header.linkedin) : null],
    ["GitHub", header.github ? url(header.github) : null],
    ["Nationality", header.nationality ? { label: header.nationality } : null],
    ["Born", header.dateOfBirth ? { label: header.dateOfBirth } : null],
    [
      "Work auth.",
      header.workAuthorization ? { label: header.workAuthorization } : null,
    ],
  ];
  const valueStyle = {
    fontSize: s.fontSize,
    lineHeight: s.lineHeight,
    color: s.textColor,
  } as const;
  return (
    <View style={{ marginTop: s.sp(3), alignSelf: "stretch" }}>
      {rows.map(([label, value]) =>
        value ? (
          <View
            key={label}
            style={{ flexDirection: "row", columnGap: s.sp(6) }}
          >
            <Text
              style={{
                width: s.sp(56),
                flexShrink: 0,
                textAlign: "right",
                fontSize: s.smallFontSize,
                lineHeight: s.lineHeight,
                color: s.secondaryColor,
              }}
            >
              {label}
            </Text>
            {value.href ? (
              <Link
                src={value.href}
                style={{ ...valueStyle, flex: 1, textDecoration: "none" }}
              >
                {fitLabel(value.label, width, s.fontSize)}
              </Link>
            ) : (
              <Text style={{ ...valueStyle, flex: 1 }}>{value.label}</Text>
            )}
          </View>
        ) : null
      )}
    </View>
  );
}

// ── Section Heading Components (styled per heading type) ────────────────────

const SectionHeading = memo(function SectionHeading({
  title,
  s,
  headingStyle,
  isSidebar,
  isSolidSidebar,
  smallCaps,
  centered,
}: {
  title: string;
  s: ResolvedPDFStyles;
  headingStyle: HeadingStyle;
  isSidebar?: boolean;
  isSolidSidebar?: boolean;
  smallCaps?: boolean;
  centered?: boolean;
}) {
  const {
    primaryColor,
    secondaryColor,
    accentColor,
    backgroundColor,
    fontFamily,
    headingFontSize,
  } = s;
  // Spec: heading margin-top 0, margin-bottom 4.5pt; centered headings are
  // centered for every style (DOM: `justify-center text-center`).
  const textAlign = centered ? ("center" as const) : undefined;

  // A `sidebarFill: "solid"` sidebar remaps primary/secondary/accent to
  // `backgroundColor` (light-on-dark text) — a heading border in that same
  // flat color is invisible against the text, so it needs a translucent
  // variant instead. Mirrors DOM's `theme.backgroundColor + "60"` override
  // for `isSolidSidebarColumn` (TemplateEngine.tsx:173-174), which applies
  // regardless of heading style, not just "accent-rule". `borderTint`, not
  // `withAlpha` — this feeds `borderColor`/`border*Color` props, and an
  // `rgba(...)` string there gets misparsed by react-pdf/pdfkit into a
  // wildly wrong (often red- or green-dominant) color. See borderTint's
  // doc comment in resolveStyles.ts.
  const sidebarBorderColor =
    isSidebar && isSolidSidebar ? borderTint(backgroundColor, "60") : undefined;

  const isUppercase = headingStyle === "uppercase";
  const isBar = headingStyle === "bar";
  const isSerif = headingStyle === "serif";
  const isPlain = headingStyle === "plain";
  const isAccentRule = headingStyle === "accent-rule";
  // "gutter" lays out as a gutter only in a single-column main column (see
  // `renderSection`); everywhere else it falls back to "rule-above".
  const isRuleAbove =
    headingStyle === "rule-above" || headingStyle === "gutter";
  const isBoxed = headingStyle === "boxed";
  const isAccentLead = headingStyle === "accent-lead";
  // ponytail: @react-pdf has no reliable fontVariant: small-caps support, so
  // approximate it with an uppercase title at a slightly reduced size.
  const displayTitle = smallCaps ? title.toUpperCase() : title;
  const capsFontSize = smallCaps ? headingFontSize - 1 : headingFontSize;
  const capsSpacing = smallCaps ? 1 : 0;

  // Spec: `uppercase` and `serif` draw no rule (DOM wins).
  if (isUppercase) {
    return (
      <View style={{ marginTop: 0, marginBottom: s.sp(4.5) }}>
        <Text
          style={{
            fontFamily,
            fontSize: headingFontSize,
            fontWeight: 600,
            letterSpacing: 0.5,
            textAlign,
            color: primaryColor,
          }}
        >
          {title.toUpperCase()}
        </Text>
      </View>
    );
  }

  // Spec: bar is primaryColor, 3pt, unscaled.
  if (isBar) {
    return (
      <View
        style={{
          marginTop: 0,
          marginBottom: s.sp(4.5),
          borderLeftWidth: 3,
          borderLeftColor: sidebarBorderColor ?? primaryColor,
          paddingLeft: s.sp(6),
        }}
      >
        <Text
          style={{
            fontFamily,
            fontSize: capsFontSize,
            fontWeight: 600,
            letterSpacing: capsSpacing,
            textAlign,
            color: primaryColor,
          }}
        >
          {displayTitle}
        </Text>
      </View>
    );
  }

  if (isSerif) {
    return (
      <View style={{ marginTop: 0, marginBottom: s.sp(4.5) }}>
        <Text
          style={{
            fontFamily: SERIF_HEADING_FONT_FAMILY,
            fontSize: smallCaps ? headingFontSize - 1 : headingFontSize,
            fontWeight: 600,
            fontStyle: "italic",
            letterSpacing: smallCaps ? 1 : 0,
            textAlign,
            color: primaryColor,
          }}
        >
          {displayTitle}
        </Text>
      </View>
    );
  }

  if (isAccentRule) {
    return (
      <View
        style={{
          marginTop: 0,
          marginBottom: s.sp(4.5),
          borderBottomWidth: 2,
          borderBottomColor: sidebarBorderColor ?? accentColor,
          paddingBottom: s.sp(3),
        }}
      >
        <Text
          style={{
            fontFamily,
            fontSize: capsFontSize,
            fontWeight: 600,
            letterSpacing: capsSpacing,
            textAlign,
            color: primaryColor,
          }}
        >
          {displayTitle}
        </Text>
      </View>
    );
  }

  if (isPlain) {
    return (
      <View style={{ marginTop: 0, marginBottom: s.sp(4.5) }}>
        <Text
          style={{
            fontFamily,
            fontSize: capsFontSize,
            fontWeight: 600,
            letterSpacing: capsSpacing,
            textAlign,
            color: primaryColor,
          }}
        >
          {displayTitle}
        </Text>
      </View>
    );
  }

  if (isRuleAbove) {
    return (
      <View
        style={{
          marginTop: 0,
          marginBottom: s.sp(4.5),
          borderTopWidth: 1,
          borderTopColor:
            sidebarBorderColor ?? borderTint(secondaryColor, "60"),
          paddingTop: s.sp(6),
        }}
      >
        <Text
          style={{
            fontFamily,
            fontSize: headingFontSize,
            fontWeight: 600,
            letterSpacing: 1.5,
            textAlign,
            color: primaryColor,
          }}
        >
          {title.toUpperCase()}
        </Text>
      </View>
    );
  }

  // First 3 characters in the accent colour, the rest in the text colour (the
  // heading colour often equals the accent), then a thin full-width rule on
  // the same row (DOM: flex-1, centred). A solid sidebar keeps its light
  // heading colour for the remainder.
  if (isAccentLead) {
    const leadRestColor =
      isSidebar && isSolidSidebar ? primaryColor : s.textColor;
    return (
      <View
        style={{
          marginTop: 0,
          marginBottom: s.sp(4.5),
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily,
            fontSize: capsFontSize,
            fontWeight: 600,
            letterSpacing: capsSpacing,
            textAlign,
            color: leadRestColor,
          }}
        >
          <Text style={{ color: accentColor }}>{displayTitle.slice(0, 3)}</Text>
          {displayTitle.slice(3)}
        </Text>
        <View
          style={{
            flex: 1,
            marginLeft: s.sp(6),
            borderTopWidth: 0.75,
            borderTopColor: sidebarBorderColor ?? borderTint(s.textColor, "33"),
          }}
        />
      </View>
    );
  }

  if (isBoxed) {
    return (
      <View
        style={{
          marginTop: 0,
          marginBottom: s.sp(4.5),
          borderWidth: 1,
          borderColor: sidebarBorderColor ?? borderTint(secondaryColor, "60"),
          paddingVertical: s.sp(3),
          paddingHorizontal: s.sp(6),
          alignItems: "center",
        }}
      >
        <Text
          style={{
            fontFamily,
            fontSize: headingFontSize,
            fontWeight: 600,
            letterSpacing: 1,
            textAlign: "center",
            color: primaryColor,
          }}
        >
          {title.toUpperCase()}
        </Text>
      </View>
    );
  }

  // default: underline
  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: sidebarBorderColor ?? secondaryColor,
        paddingBottom: s.sp(3),
        marginTop: 0,
        marginBottom: s.sp(4.5),
      }}
    >
      <Text
        style={{
          fontFamily,
          fontSize: capsFontSize,
          fontWeight: 600,
          letterSpacing: capsSpacing,
          textAlign,
          color: primaryColor,
        }}
      >
        {displayTitle}
      </Text>
    </View>
  );
});

/** Flattens nested Fragments (builders return `<>{entries()}</>`) into the
 * section's top-level items — same as `SectionGroup`'s flatten. */
const flattenNodes = (node: React.ReactNode): React.ReactNode[] =>
  React.Children.toArray(node).flatMap((child) =>
    React.isValidElement(child) && child.type === React.Fragment
      ? flattenNodes((child.props as { children?: React.ReactNode }).children)
      : [child]
  );

interface PDFTemplateEngineProps extends PDFTemplateProps {
  config: TemplateConfig;
}

const NAME_FONT_WEIGHT: Record<ResolvedTemplateConfig["nameWeight"], number> = {
  light: 300,
  normal: 400,
  bold: 700,
};

/**
 * PDF Template Engine — mirrors TemplateEngine.tsx for DOM rendering.
 * Uses buildSections() to get ordered/hidden/custom-aware section list,
 * then renders each via PDF_SECTION_REGISTRY builders, laid out per config.
 */
export const PDFTemplateEngine: React.FC<PDFTemplateEngineProps> = ({
  resume,
  styles: s,
  config: rawConfig,
}) => {
  const config = resolveTemplateConfig(rawConfig);
  const {
    primaryColor,
    secondaryColor,
    accentColor,
    textColor,
    backgroundColor,
    fontFamily,
    fontSize,
    smallFontSize,
    nameFontSize,
    marginPt,
    pageFormat,
  } = s;

  const sectionLayout = getSectionLayout(resume);
  const headerHidden = sectionLayout.hidden.includes("header");

  // Use buildSections to get ordered, hidden-filtered sections
  const instances = buildSections(resume, config);
  const col0Instances = instances.filter((s) => s.column === 0);
  const col1Instances = instances.filter((s) => s.column === 1);

  // ── Header ──────────────────────────────────────────────────────────────
  const headerStyle = config.header;
  const isFilled = headerStyle === "band" || headerStyle === "gradient";
  const contentWidthPt = getPagePt(pageFormat).w - 2 * marginPt;
  const contactNode = (
    color: string,
    centered?: boolean,
    width = contentWidthPt,
    stacked?: boolean
  ) => (
    <ContactLine
      header={resume.header}
      color={color}
      fontSize={smallFontSize}
      lineHeight={s.lineHeight}
      centered={centered}
      width={width}
      stacked={stacked}
    />
  );
  const photoSizePt = s.sp(60);
  const photoShape = config.photoShape;
  const photoFrameStyle = config.photoFrame;
  // ponytail: react-pdf has no box-shadow support, so "shadow" frames
  // approximate elevation with a thin hairline border instead of a real shadow.
  const photoFrameBorder =
    photoFrameStyle === "none"
      ? {}
      : photoFrameStyle === "shadow"
        ? { borderWidth: 0.75, borderColor: borderTint(textColor, "33") }
        : { borderWidth: 2, borderColor: s.primaryColor };
  const photoImage = resume.header.photoDataUrl ? (
    // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image (not next/image's), no alt prop
    <Image
      src={resume.header.photoDataUrl}
      style={{
        width: photoSizePt,
        height: photoSizePt,
        borderRadius: photoRadius(photoShape, photoSizePt),
        ...photoFrameBorder,
      }}
    />
  ) : null;

  // photo-right: 4:5 portrait (72x90pt); radius follows the short side.
  const photoPortraitImage = resume.header.photoDataUrl ? (
    // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image (not next/image's), no alt prop
    <Image
      src={resume.header.photoDataUrl}
      style={{
        width: s.sp(72),
        height: s.sp(90),
        borderRadius: photoRadius(photoShape, s.sp(72)),
        ...photoFrameBorder,
      }}
    />
  ) : null;

  const nameFontWeight = NAME_FONT_WEIGHT[config.nameWeight];

  const bandContent = (
    <View style={{ flex: 1 }}>
      <Text
        style={{
          fontSize: nameFontSize,
          lineHeight: 1.25,
          fontWeight: nameFontWeight,
          color: backgroundColor,
          marginBottom: s.sp(3),
        }}
      >
        {resume.header.name}
      </Text>
      {resume.header.headline ? (
        <Text
          style={{
            lineHeight: s.lineHeight,
            fontSize,
            color: backgroundColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.headline}
        </Text>
      ) : null}
      {contactNode(backgroundColor)}
    </View>
  );

  const plainContent = (
    <View style={{ flex: 1 }}>
      <Text
        style={{
          fontSize: nameFontSize,
          lineHeight: 1.25,
          fontWeight: nameFontWeight,
          color: primaryColor,
          marginBottom: s.sp(3),
        }}
      >
        {resume.header.name}
      </Text>
      {resume.header.headline ? (
        <Text
          style={{
            lineHeight: s.lineHeight,
            fontSize,
            color: accentColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.headline}
        </Text>
      ) : null}
      {contactNode(secondaryColor)}
    </View>
  );

  const leftAccentContent = (
    <View style={{ flex: 1 }}>
      <Text
        style={{
          fontSize: nameFontSize,
          lineHeight: 1.25,
          fontWeight: nameFontWeight,
          color: primaryColor,
          marginBottom: s.sp(3),
        }}
      >
        {resume.header.name}
      </Text>
      {resume.header.headline ? (
        <Text
          style={{
            lineHeight: s.lineHeight,
            fontSize,
            color: accentColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.headline}
        </Text>
      ) : null}
      {contactNode(secondaryColor)}
    </View>
  );

  const minimalContent = (
    <View style={{ flex: 1 }}>
      <Text
        style={{
          fontSize: nameFontSize,
          lineHeight: 1.25,
          fontWeight: nameFontWeight,
          color: primaryColor,
          marginBottom: s.sp(2),
        }}
      >
        {resume.header.name}
      </Text>
      {/* Stacked under the name, like the DOM minimal header. */}
      {resume.header.headline ? (
        <Text
          style={{
            lineHeight: s.lineHeight,
            fontSize,
            color: accentColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.headline}
        </Text>
      ) : null}
      {contactNode(secondaryColor)}
    </View>
  );

  const underlineContent = (
    <View style={{ flex: 1 }}>
      <Text
        style={{
          fontSize: nameFontSize,
          lineHeight: 1.25,
          fontWeight: nameFontWeight,
          color: primaryColor,
          marginBottom: s.sp(3),
        }}
      >
        {resume.header.name}
      </Text>
      {resume.header.headline ? (
        <Text
          style={{
            lineHeight: s.lineHeight,
            fontSize,
            color: accentColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.headline}
        </Text>
      ) : null}
      {contactNode(secondaryColor)}
    </View>
  );

  // react-pdf/PDFKit has no CSS `background: linear-gradient(...)` shorthand
  // — a plain View style silently drops it and paints no fill at all, which
  // left "gradient" headers with an invisible box (white header text on a
  // transparent/white background). A real gradient needs an <Svg> layer with
  // <LinearGradient>/<Rect>, the same pattern BackgroundPdf.tsx already uses
  // for page backgrounds: absolutely positioned behind the header content,
  // sized via a 0–1 viewBox so it stretches to whatever the header's final
  // layout box turns out to be.
  const headerGradientFill =
    headerStyle === "gradient" ? (
      <Svg
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id="headerGradient" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={s.primaryColor} />
            <Stop offset="100%" stopColor={accentColor} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={1} height={1} fill="url(#headerGradient)" />
      </Svg>
    ) : null;

  const headerNode = headerHidden ? null : isFilled ? (
    // Padding derives from the page margin — top/sides `marginPt * 0.6`,
    // bottom `* 0.3`. DOM uses the same formula via the `page-fill-*` /
    // `page-fill-end-*` spacing tokens (global.css, TemplateEngine.tsx).
    <View
      style={{
        position: "relative",
        marginBottom: s.sp(12),
        borderRadius: 4,
        overflow: "hidden",
        paddingTop: marginPt * 0.6,
        paddingLeft: marginPt * 0.6,
        paddingRight: marginPt * 0.6,
        paddingBottom: marginPt * 0.3,
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
        ...(headerStyle === "band" ? { backgroundColor: s.primaryColor } : {}),
      }}
    >
      {headerGradientFill}
      {bandContent}
      {photoImage}
    </View>
  ) : headerStyle === "left-accent" ? (
    <View
      style={{
        marginBottom: s.sp(12),
        paddingLeft: s.sp(10),
        borderLeftWidth: s.sp(4),
        borderLeftColor: s.accentColor,
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
      }}
    >
      {leftAccentContent}
      {photoImage}
    </View>
  ) : headerStyle === "centered" ? (
    // academic-serif — bottom rule like the underline fallback, matching
    // DOM's `isBottomRuled`. A photo sits beside the centered stack (not
    // above it), mirroring TemplateEngine.tsx.
    <View
      style={{
        marginBottom: s.sp(6),
        paddingBottom: s.sp(6),
        borderBottomWidth: 2,
        borderBottomColor: s.primaryColor,
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
      }}
    >
      <View style={{ flex: 1, alignItems: "center" }}>
        <Text
          style={{
            fontSize: nameFontSize,
            lineHeight: 1.25,
            fontWeight: nameFontWeight,
            color: primaryColor,
            marginBottom: s.sp(3),
            textAlign: "center",
          }}
        >
          {resume.header.name}
        </Text>
        {resume.header.headline ? (
          <Text
            style={{
              lineHeight: s.lineHeight,
              fontSize,
              color: accentColor,
              marginBottom: s.sp(3),
              textAlign: "center",
            }}
          >
            {resume.header.headline}
          </Text>
        ) : null}
        {contactNode(
          secondaryColor,
          true,
          photoImage ? contentWidthPt - photoSizePt - s.sp(10) : contentWidthPt
        )}
      </View>
      {photoImage}
    </View>
  ) : headerStyle === "minimal" ? (
    <View
      style={{
        marginBottom: s.sp(12),
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
      }}
    >
      {minimalContent}
      {photoImage}
    </View>
  ) : headerStyle === "photo-right" ? (
    // German Lebenslauf: name + headline over a labelled details table, a
    // 4:5 portrait photo top-right, thin rule underneath (6pt padding + 6pt
    // margin like the other ruled headers). Without a photo the table takes
    // the full width. Mirrors DOM's `isPhotoRight` (TemplateEngine.tsx).
    <View
      style={{
        marginBottom: s.sp(6),
        paddingBottom: s.sp(6),
        borderBottomWidth: 0.75,
        borderBottomColor: borderTint(secondaryColor, "40"),
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: s.sp(10),
      }}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontSize: nameFontSize,
            lineHeight: 1.25,
            fontWeight: nameFontWeight,
            color: primaryColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.name}
        </Text>
        {resume.header.headline ? (
          <Text
            style={{
              lineHeight: s.lineHeight,
              fontSize,
              color: accentColor,
              marginBottom: s.sp(3),
            }}
          >
            {resume.header.headline}
          </Text>
        ) : null}
        <DetailsTable
          header={resume.header}
          s={s}
          width={
            contentWidthPt -
            s.sp(56) -
            s.sp(6) -
            (photoPortraitImage ? s.sp(72) + s.sp(10) : 0)
          }
        />
      </View>
      {photoPortraitImage}
    </View>
  ) : headerStyle === "plain" ? (
    <View
      style={{
        marginBottom: s.sp(12),
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
      }}
    >
      {plainContent}
      {photoImage}
    </View>
  ) : headerStyle === "boxed" ? (
    // Echoes entryStyle "table"'s bordered look (bjet-professional): a 1px
    // box around the whole header, name row separated from the contact row
    // by a bottom rule.
    <View
      style={{
        marginBottom: s.sp(12),
        borderWidth: 1,
        borderColor: borderTint(secondaryColor, "40"),
        borderRadius: 3,
        padding: s.sp(12),
      }}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: s.sp(10) }}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: nameFontSize,
              lineHeight: 1.25,
              fontWeight: nameFontWeight,
              color: primaryColor,
              marginBottom: s.sp(3),
            }}
          >
            {resume.header.name}
          </Text>
          {resume.header.headline ? (
            <Text
              style={{ lineHeight: s.lineHeight, fontSize, color: accentColor }}
            >
              {resume.header.headline}
            </Text>
          ) : null}
        </View>
        {photoImage}
      </View>
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: borderTint(secondaryColor, "40"),
          marginTop: s.sp(6),
          paddingTop: s.sp(6),
        }}
      >
        {contactNode(secondaryColor)}
      </View>
    </View>
  ) : headerStyle === "split" ? (
    // two-tone: left ~55% solid primaryColor (name/headline in
    // backgroundColor), right ~45% tinted accentColor for the contact stack
    // + photo. DOM's wrapper additionally carries a `pb-3` *outside* both
    // filled blocks (the shared `mb-5 pb-3` base class, see
    // TemplateEngine.tsx's `headerWrapperClassName`) — PDF had no equivalent,
    // so the two filled blocks visually ran right up against
    // `marginBottom`. Spec: header → first section is exactly sp(12), so the
    // outer bottom gap is folded into `marginBottom`. `overflow: hidden` +
    // radius 4 clips the inner colored blocks to the rounded corners.
    <View
      style={{
        marginBottom: s.sp(12),
        flexDirection: "row",
        borderRadius: 4,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: "55%",
          backgroundColor: s.primaryColor,
          padding: marginPt * 0.5,
          flexDirection: "row",
          alignItems: "center",
          gap: s.sp(8),
        }}
      >
        {photoImage}
        <View style={{ flex: 1, justifyContent: "center" }}>
          <Text
            style={{
              fontSize: nameFontSize,
              lineHeight: 1.25,
              fontWeight: nameFontWeight,
              color: backgroundColor,
              marginBottom: s.sp(3),
            }}
          >
            {resume.header.name}
          </Text>
          {resume.header.headline ? (
            <Text
              style={{
                lineHeight: s.lineHeight,
                fontSize,
                color: backgroundColor,
              }}
            >
              {resume.header.headline}
            </Text>
          ) : null}
        </View>
      </View>
      <View
        style={{
          width: "45%",
          backgroundColor: withAlpha(accentColor, "1a"),
          padding: marginPt * 0.5,
          flexDirection: "row",
          alignItems: "center",
          gap: s.sp(8),
        }}
      >
        <View style={{ flex: 1 }}>
          {contactNode(
            secondaryColor,
            false,
            contentWidthPt * 0.45 - marginPt,
            true
          )}
        </View>
      </View>
    </View>
  ) : headerStyle === "overline" ? (
    // european-modern: small letterspaced headline above a light-weight
    // name — mirrors DOM's `isOverline` flip of `{headlineNode}{nameNode}`
    // (TemplateEngine.tsx). No bottom rule in either engine.
    <View
      style={{
        marginBottom: s.sp(12),
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
      }}
    >
      <View style={{ flex: 1 }}>
        {resume.header.headline ? (
          <Text
            style={{
              lineHeight: s.lineHeight,
              fontSize: smallFontSize,
              color: accentColor,
              marginBottom: s.sp(3),
              letterSpacing: 1.5,
              textTransform: "uppercase",
            }}
          >
            {resume.header.headline}
          </Text>
        ) : null}
        <Text
          style={{
            fontSize: nameFontSize,
            lineHeight: 1.25,
            fontWeight: nameFontWeight,
            color: primaryColor,
            marginBottom: s.sp(3),
          }}
        >
          {resume.header.name}
        </Text>
        {contactNode(secondaryColor)}
      </View>
      {photoImage}
    </View>
  ) : (
    // Default/"underline" fallback (business-professional) — DOM's
    // `isBottomRuled` (TemplateEngine.tsx) draws `border-b-2` for this and
    // "centered" only; the 12pt gap splits 6pt padding + 6pt margin.
    <View
      style={{
        marginBottom: s.sp(6),
        paddingBottom: s.sp(6),
        borderBottomWidth: 2,
        borderBottomColor: s.primaryColor,
        flexDirection: "row",
        alignItems: "center",
        gap: s.sp(10),
      }}
    >
      {underlineContent}
      {photoImage}
    </View>
  );

  // A `sidebarFill: "solid"` sidebar (tech-sidebar) forces its heading/accent
  // colors to `backgroundColor` so they read light-on-dark instead of the
  // usual primary/secondary/accent colors. Substituting these fields on the
  // `styles` bag handed to both `SectionHeading` and the section builders
  // covers every color they draw from theme, plus `textColor` (below) for
  // section body text — most section `Text`s set `color` explicitly (e.g.
  // `PdfTableUnit`'s label in `pdf/sections.tsx`), so inheriting `color` from
  // the sidebar container alone isn't enough; `s.textColor` is the actual
  // remaining leak the old comment here (which referenced "Cluster 2" and a
  // nonexistent hardcoded-gray-literal issue) missed.
  //
  // Latent trap: this also remaps `accentColor`/`secondaryColor` to
  // `backgroundColor`, which feeds `withAlpha(accentColor, "1a")` (chips) and
  // `withAlpha(secondaryColor, "40")` (table) elsewhere — a near-invisible
  // white-on-primary tint if a solid sidebar ever uses those skill styles.
  // tech-sidebar uses `list` today so it isn't hit; left as a comment rather
  // than building tint-aware machinery for a case that doesn't occur yet.
  const isSolidSidebar = config.sidebarFill === "solid";
  const sidebarStyles: ResolvedPDFStyles = isSolidSidebar
    ? {
        ...s,
        primaryColor: backgroundColor,
        secondaryColor: backgroundColor,
        accentColor: backgroundColor,
        textColor: backgroundColor,
      }
    : s;

  /** Text width of a column, in pt (paddings: `outerPadX` + `gutterX`). */
  const columnWidth = (isSidebar: boolean) => {
    if (config.columns === 1) {
      return contentWidthPt * (config.heading === "gutter" ? 0.84 : 1);
    }
    const [side, main] = config.columnRatio ?? [0.35, 0.65];
    return (
      getPagePt(pageFormat).w * (isSidebar ? side : main) - marginPt * 1.35
    );
  };

  // ── Helper: Render section with heading ──────────────────────────────────
  const renderSection = (
    instance: { id: string; type: string; title: string; column?: 0 | 1 },
    isSidebar = false,
    showDivider = false,
    first = false
  ) => {
    const builder = PDF_SECTION_REGISTRY[instance.type];
    if (!builder) return null;

    const sectionStyles = isSidebar ? sidebarStyles : s;

    const content = builder({
      resume,
      instance,
      styles: sectionStyles,
      config,
      width: columnWidth(isSidebar),
    });

    if (!content) return null;

    // Gutter layout (single column, main column only): label in a left 16%
    // column beside the section's first item in the other 84%, under a
    // hairline spanning the full width — one `wrap={false}` unit, like the
    // DOM's single paginator block. Later items are indented by the gutter
    // and carry no label.
    if (config.columns === 1 && config.heading === "gutter" && !isSidebar) {
      const [firstItem, ...restItems] = flattenNodes(content);
      return (
        <View key={instance.id} style={{ marginTop: first ? 0 : s.sectionGap }}>
          <View
            wrap={false}
            style={{
              borderTopWidth: 0.5,
              borderTopColor: borderTint(s.textColor, "55"),
              paddingTop: s.sp(6),
              flexDirection: "row",
            }}
          >
            <View style={{ width: "16%", paddingRight: s.sp(6) }}>
              <Text
                style={{
                  fontFamily: s.fontFamily,
                  fontSize: s.smallFontSize,
                  fontWeight: 700,
                  letterSpacing: 0.5,
                  color: s.primaryColor,
                }}
              >
                {instance.title.toUpperCase()}
              </Text>
            </View>
            <View style={{ width: "84%" }}>{firstItem}</View>
          </View>
          {restItems.map((item, i) => (
            <View key={i} style={{ paddingLeft: "16%" }}>
              {item}
            </View>
          ))}
        </View>
      );
    }

    const headingStyleForColumn =
      isSidebar && config.columns === 2
        ? config.headingSidebar
        : config.heading;

    const heading = (
      <SectionHeading
        title={instance.title}
        s={sectionStyles}
        headingStyle={headingStyleForColumn}
        isSidebar={isSidebar}
        isSolidSidebar={isSolidSidebar}
        smallCaps={config.headingSmallCaps}
        centered={config.headingAlign === "center"}
      />
    );

    // Mirrors DOM's `<hr className="mb-4">` (secondaryColor + "30") drawn
    // above each section heading except the first in its column.
    const divider = showDivider ? (
      <View
        style={{
          borderTopWidth: 0.75,
          borderTopColor: borderTint(secondaryColor, "30"),
          marginBottom: s.sp(12),
        }}
      />
    ) : null;

    return (
      // Gap as marginTop on every section but its column's first: react-pdf
      // counts a View's marginBottom when deciding whether to break before
      // it, so a section ending within `sectionGap` of the page bottom was
      // pushed whole onto the next page (elegant-timeline page 1 left empty).
      <View key={instance.id} style={{ marginTop: first ? 0 : s.sectionGap }}>
        {divider}
        <SectionGroup heading={heading}>{content}</SectionGroup>
      </View>
    );
  };

  // A column's "first" section is the first that renders: an empty one
  // (builder → null) before it must not hand it the section gap/divider.
  const renderColumn = (
    instances: typeof col0Instances,
    isSidebar: boolean
  ) => {
    const rendered = instances.map((instance) =>
      renderSection(instance, isSidebar)
    );
    const firstIdx = rendered.findIndex(Boolean);
    return instances.map((instance, i) =>
      i < firstIdx
        ? null
        : renderSection(
            instance,
            isSidebar,
            config.sectionDivider && i > firstIdx,
            i === firstIdx
          )
    );
  };

  // ── Render columns ──────────────────────────────────────────────────────
  if (config.columns === 1) {
    // Single-column layout
    const sections = renderColumn(col0Instances, false);

    return (
      <Document>
        <Page
          size={pageFormat}
          style={{
            fontFamily,
            fontSize,
            color: textColor,
            backgroundColor,
            padding: marginPt,
          }}
        >
          <BackgroundPdf styles={s} />
          {headerNode}
          {sections}
        </Page>
      </Document>
    );
  }

  // Two-column layout
  const [ratio0, ratio1] = config.columnRatio ?? [0.35, 0.65];
  const sidebarBg =
    config.sidebarFill === "solid"
      ? s.primaryColor
      : config.sidebarFill === "tint"
        ? withAlpha(secondaryColor, "1a")
        : undefined;
  // `sidebarSide: "right"` swaps which physical side the sidebar renders on
  // (creative-modern); `headerSpan: "main"` renders the header inside the
  // main column instead of full page width, so a `sidebarFill: "solid"`
  // sidebar (tech-sidebar) can stretch the full column height uninterrupted
  // by it — `alignItems: "stretch"` on the row below makes the sidebar's
  // background match whichever column (header + content, or content alone)
  // ends up taller.
  const sidebarRight = config.sidebarSide === "right";
  const headerSpansMain = config.headerSpan === "main";

  const col0Sections = renderColumn(col0Instances, true);
  const col1Sections = renderColumn(col1Instances, false);

  // Horizontal insets mirror the DOM engine's geometry (TemplateEngine.tsx):
  // `outerPadX` (page edge → column text) is the full margin, `gutterX`
  // (between the two columns) is a fraction of it — PDF previously used a
  // uniform `marginPt * 0.7` for both, putting sidebar text ~11pt closer to
  // the page edge than the preview shows.
  const outerPadX = marginPt;
  const gutterX = marginPt * 0.35;
  // Vertical page margin (marginPt top/bottom on EVERY page) lives on the
  // `<Page>` itself, so the columns carry only horizontal padding.

  const sidebarView = (
    <View
      key="sidebar"
      style={{
        width: `${ratio0 * 100}%`,
        // No backgroundColor here — a "solid" fill is painted full page
        // height by the fixed `sidebarFillView` below instead (see its
        // comment). Text color still needs the contrast override.
        color: isSolidSidebar ? backgroundColor : undefined,
        paddingLeft: sidebarRight ? gutterX : outerPadX,
        paddingRight: sidebarRight ? outerPadX : gutterX,
      }}
    >
      {col0Sections}
    </View>
  );

  // Paints a "solid" or "tint" sidebar fill as a `fixed` full-page-height
  // layer behind the content, the same pattern as `BackgroundPdf` — instead
  // of relying on `alignItems: "stretch"` to match the taller column's
  // height, which left the fill short of the page bottom on short content
  // and didn't repeat per page on multi-page exports.
  const { w: pagePtW, h: pagePtH } = getPagePt(pageFormat);
  const sidebarFillView = sidebarBg && (
    <View
      key="sidebar-fill"
      fixed
      style={{
        position: "absolute",
        top: 0,
        left: sidebarRight ? undefined : 0,
        right: sidebarRight ? 0 : undefined,
        width: ratio0 * pagePtW,
        height: pagePtH,
        backgroundColor: sidebarBg,
      }}
    />
  );

  const mainView = (
    <View
      key="main"
      style={{
        width: `${ratio1 * 100}%`,
        paddingLeft: sidebarRight ? outerPadX : gutterX,
        paddingRight: sidebarRight ? gutterX : outerPadX,
      }}
    >
      {/* DOM renders `headerNode` bare here (TemplateEngine.tsx:814) — no
          extra wrapper margin, since `headerNode` already owns its own
          `marginBottom`. The removed wrapper View previously double-counted
          that gap on top of headerNode's own spacing. */}
      {headerSpansMain && headerNode}
      {col1Sections}
    </View>
  );

  return (
    <Document>
      <Page
        size={pageFormat}
        style={{
          fontFamily,
          fontSize,
          color: textColor,
          backgroundColor,
          paddingTop: marginPt,
          paddingBottom: marginPt,
        }}
      >
        <BackgroundPdf styles={s} />
        {sidebarFillView}

        {/* Header spans full width, unless headerSpan: "main" renders it
            inside the main column instead (see mainView above).
            `paddingBottom: 0` — headerNode already carries its own
            `marginBottom`; the previous `marginPt * 0.5` here double-counted
            that gap (DOM's equivalent wrapper is `padding: marginPx,
            paddingBottom: 0`, see TemplateEngine.tsx:830). */}
        {!headerSpansMain && headerNode && (
          <View style={{ paddingHorizontal: marginPt }}>{headerNode}</View>
        )}

        {/* Two-column body. The sidebar's own background is now the fixed
            `sidebarFillView` layer above, so this row no longer needs
            `alignItems: "stretch"` to fake a full-height fill — which also
            used to fight react-pdf's per-page pagination on multi-page
            resumes (each `wrap={false}` entry paginates independently). */}
        <View style={{ flexDirection: "row" }}>
          {sidebarRight ? [mainView, sidebarView] : [sidebarView, mainView]}
        </View>
      </Page>
    </Document>
  );
};
