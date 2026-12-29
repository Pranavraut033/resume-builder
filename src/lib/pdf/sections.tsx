import { Link, Text, View } from "@react-pdf/renderer";
import React from "react";

import { bulletGlyph } from "@/components/job-v2/engine/bulletGlyph";
import { creditsTwoUp } from "@/components/job-v2/engine/credits";
import {
  skillBlockSlices,
  skillColumnsPerRow,
  skillGridStacked,
} from "@/components/job-v2/engine/skillLayout";
import { ResolvedTemplateConfig } from "@/components/job-v2/engine/types";
import { formatDateRange } from "@/lib/date";
import { isHtml, htmlToPlainText } from "@/lib/htmlUtils";
import { languageLevelLabel, parseLanguageLevel } from "@/lib/languageLevel";
import { breakUrl, urlLabel, withProtocol } from "@/lib/urlLabel";
import { HeadingStyle } from "@/types/customization";
import { ResumeJSON, Skill } from "@/types/resume";

import { htmlToPdfNodes } from "./htmlToPdf";
import { borderTint, ResolvedPDFStyles, withAlpha } from "./resolveStyles";

import type { Styles } from "@react-pdf/renderer";

type Style = Styles[string];

/** A web address as visible, clickable text after a name or date. One wider
 * than `width` (pt) starts on its own line and is broken by `breakUrl`. */
function linkText(url: string, s: ResolvedPDFStyles, width: number) {
  // 0.6em per character: the widest (monospace) font on offer.
  const max = Math.max(Math.floor(width / (s.smallFontSize * 0.6)), 8);
  const lines = breakUrl(urlLabel(url), max);
  return (
    <Text
      style={{
        fontSize: s.smallFontSize,
        fontWeight: 400,
        color: s.secondaryColor,
      }}
    >
      {/* One plain space: after two, a wrapped line ends in a "-". */}
      {lines.length > 1 ? "\n" : " "}
      <Link
        src={withProtocol(url)}
        style={{ color: s.secondaryColor, textDecoration: "none" }}
      >
        {lines.join("\n")}
      </Link>
    </Text>
  );
}

/** Rich-text field → react-pdf nodes (paragraphs, lists, bold, links) via
 * `htmlToPdfNodes`. Plain strings (no tags) render as one Text, unchanged.
 * The last node's trailing margin is zeroed so a field never leaves a gap
 * after itself — the caller owns all spacing. `fontSize` defaults to body. */
function rich(
  text: string | null | undefined,
  s: ResolvedPDFStyles,
  opts: { fontSize?: number; justify?: boolean } = {}
): React.ReactNode {
  if (!text) return null;
  const fontSize = opts.fontSize ?? s.fontSize;
  const nodes: React.ReactElement<{ style?: Style }>[] = isHtml(text)
    ? htmlToPdfNodes(text, s, { fontSize })
    : [
        <Text
          key={0}
          style={{
            fontFamily: s.fontFamily,
            fontSize,
            color: s.textColor,
            lineHeight: s.lineHeight,
          }}
        >
          {text}
        </Text>,
      ];
  const last = nodes.length - 1;
  return nodes.map((n, i) =>
    React.cloneElement(n, {
      style: {
        ...n.props.style,
        ...(opts.justify ? { textAlign: "justify" as const } : {}),
        ...(i === last ? { marginBottom: 0 } : {}),
      },
    })
  );
}

/** `rich()` inside a View carrying the caller's margins; null when empty. */
function richBlock(
  text: string | null | undefined,
  s: ResolvedPDFStyles,
  opts: {
    fontSize?: number;
    justify?: boolean;
    marginTop?: number;
    marginBottom?: number;
  } = {}
): React.ReactNode {
  if (!text) return null;
  const { marginTop, marginBottom, ...richOpts } = opts;
  return (
    <View style={{ marginTop, marginBottom }}>{rich(text, s, richOpts)}</View>
  );
}

/** Hanging-indent bullet list: 10pt glyph column, text flex:1, sp(2) between. */
function bulletList(
  items: string[],
  s: ResolvedPDFStyles,
  config: ResolvedTemplateConfig,
  fontSize: number = s.fontSize
): React.ReactNode {
  if (items.length === 0) return null;
  const glyph = bulletGlyph(config.bulletStyle);
  return (
    <View>
      {items.map((a, j) => (
        <View
          key={j}
          style={{ flexDirection: "row", marginTop: j > 0 ? s.sp(2) : 0 }}
        >
          <View style={{ width: 10 }}>
            <Text
              style={{
                fontSize,
                lineHeight: s.lineHeight,
                color: s.accentColor,
              }}
            >
              {glyph}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            {rich(a, s, { fontSize, justify: config.justifyText })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Year shown in a credits row's left column: the end year, else the start year.
 * Mirror: `creditsYear` in engine/sections.tsx. */
function creditsYear(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string {
  const match = /^(\d{4})/.exec(endDate || startDate || "");
  return match ? match[1] : "";
}

type CreditsItem = {
  title: string;
  /** Web address shown after the title. */
  link?: string;
  venue: string;
  year: string;
  /** Description, rich text flattened to plain text so it stays on the row's line. */
  trailing?: string | null;
};

/** One `entryStyle: "credits"` row: `Year │ **Title** — venue  description`. The
 * year is a fixed 36pt meta-size column in the secondary colour. Mirror:
 * `creditsRow` in engine/sections.tsx. */
function PdfCreditsRow({
  item,
  s,
  width,
}: {
  item: CreditsItem;
  s: ResolvedPDFStyles;
  /** Width of the whole row, in pt. */
  width: number;
}) {
  const trailing = item.trailing
    ? isHtml(item.trailing)
      ? htmlToPlainText(item.trailing)
      : item.trailing
    : "";
  return (
    <View style={{ flexDirection: "row", columnGap: s.sp(6) }}>
      <Text
        style={{
          width: 36,
          flexShrink: 0,
          fontSize: s.smallFontSize,
          color: s.secondaryColor,
        }}
      >
        {item.year}
      </Text>
      <View
        style={{
          flex: 1,
          paddingLeft: s.sp(6),
          borderLeftWidth: 0.75,
          borderLeftColor: borderTint(s.secondaryColor, "40"),
        }}
      >
        <Text style={{ fontSize: s.fontSize, color: s.textColor }}>
          <Text style={{ fontWeight: 700 }}>{item.title}</Text>
          {item.link ? linkText(item.link, s, width - 37 - s.sp(12)) : null}
          {item.venue ? (
            <Text style={{ color: s.secondaryColor }}>
              {" — "}
              {item.venue}
            </Text>
          ) : null}
          {trailing ? (
            <Text style={{ color: s.secondaryColor, lineHeight: s.lineHeight }}>
              {" "}
              {trailing}
            </Text>
          ) : null}
        </Text>
      </View>
    </View>
  );
}

/** All rows of a credits list. Uses the same `creditsTwoUp` as the DOM engine:
 * when true, rows flow 2 per line; each line is one `wrap={false}` unit (the
 * DOM paginator block). Mirror: `withCreditsTwoUp` in engine/sections.tsx. */
function renderCreditsRows(
  s: ResolvedPDFStyles,
  items: CreditsItem[],
  width: number
): React.ReactNode {
  const perLine = creditsTwoUp(
    items.map((it) => ({ ...it, link: urlLabel(it.link ?? "") }))
  )
    ? 2
    : 1;
  const lines: CreditsItem[][] = [];
  for (let i = 0; i < items.length; i += perLine) {
    lines.push(items.slice(i, i + perLine));
  }
  return (
    <>
      {lines.map((line, i) => (
        <View
          key={i}
          wrap={false}
          style={{
            marginTop: i > 0 ? s.sp(6) : 0,
            flexDirection: "row",
            columnGap: 12,
          }}
        >
          {line.map((item, k) => (
            <View key={k} style={{ flex: 1, minWidth: 0 }}>
              <PdfCreditsRow
                item={item}
                s={s}
                width={perLine === 2 ? (width - 12) / 2 : width}
              />
            </View>
          ))}
          {perLine === 2 && line.length === 1 && <View style={{ flex: 1 }} />}
        </View>
      ))}
    </>
  );
}

/** An entry that may break between bullets: `head` (entry head + first bullet)
 * is one unbreakable unit, each `rest[k]` (one more bullet) another. */
type EntrySplit = { head: React.ReactNode; rest: React.ReactNode[] };

const isEntrySplit = (v: React.ReactNode | EntrySplit): v is EntrySplit =>
  typeof v === "object" &&
  v !== null &&
  !React.isValidElement(v) &&
  "head" in v &&
  "rest" in v;

/** Entries with sp(6) between them and no trailing margin. `tight` (rail /
 * date-column styles) skips the gap — those pad themselves to keep the rail
 * continuous. A render callback returns either a node (one atomic unit) or an
 * `EntrySplit` (see `splitEntry`) whose units each get their own
 * `wrap={false}` View, so the page may break between bullets. */
function entries<T>(
  list: T[],
  s: ResolvedPDFStyles,
  render: (item: T, i: number, last: boolean) => React.ReactNode | EntrySplit,
  tight = false
): React.ReactNode {
  return (
    <>
      {list.map((item, i) => {
        const out = render(item, i, i === list.length - 1);
        const marginTop = !tight && i > 0 ? s.sp(6) : 0;
        if (!isEntrySplit(out)) {
          return (
            <View key={i} wrap={false} style={{ marginTop }}>
              {out}
            </View>
          );
        }
        return (
          <React.Fragment key={i}>
            <View wrap={false} style={{ marginTop }}>
              {out.head}
            </View>
            {out.rest.map((unit, k) => (
              <View key={k} wrap={false}>
                {unit}
              </View>
            ))}
          </React.Fragment>
        );
      })}
    </>
  );
}

/** Splits an entry with >1 bullets into head (`headBody` + first bullet) and
 * one unit per remaining bullet; ≤1 bullets stays a single node. `wrap` is the
 * entry's container (rail / marker indent / date column) — it is applied to
 * every unit, with `head` true only on the first (dots live there) and
 * `final` true only on the last (the entry's bottom padding goes there). A
 * continuation's `paddingTop` sits INSIDE the wrapper so a rail stays
 * continuous. */
function splitEntry(
  items: string[],
  s: ResolvedPDFStyles,
  config: ResolvedTemplateConfig,
  fontSize: number,
  headBody: (bullets: React.ReactNode) => React.ReactNode,
  wrap: (
    body: React.ReactNode,
    edge: { head: boolean; final: boolean }
  ) => React.ReactNode
): React.ReactNode | EntrySplit {
  if (items.length <= 1) {
    return wrap(headBody(bulletList(items, s, config, fontSize)), {
      head: true,
      final: true,
    });
  }
  return {
    head: wrap(headBody(bulletList(items.slice(0, 1), s, config, fontSize)), {
      head: true,
      final: false,
    }),
    rest: items
      .slice(1)
      .map((item, k) =>
        wrap(
          <View style={{ paddingTop: s.sp(2) }}>
            {bulletList([item], s, config, fontSize)}
          </View>,
          { head: false, final: k === items.length - 2 }
        )
      ),
  };
}

const isRailStyle = (entryStyle: ResolvedTemplateConfig["entryStyle"]) =>
  entryStyle === "timeline" || entryStyle === "date-column";

/** Container style for timeline (continuous rail) / marker (floating dot). */
function railBox(
  s: ResolvedPDFStyles,
  timeline: boolean,
  last: boolean
): Style {
  return timeline
    ? {
        position: "relative",
        paddingLeft: s.sp(10),
        paddingBottom: last ? 0 : s.sp(6), // DOM `pb-2`
        borderLeftWidth: s.sp(2),
        borderLeftColor: s.accentColor,
      }
    : { paddingLeft: s.sp(12), position: "relative" };
}

/** 6pt dot; for a timeline it is centered on the rail (rail width via sp). */
function railDot(s: ResolvedPDFStyles, timeline: boolean) {
  return (
    <View
      style={{
        position: "absolute",
        left: timeline ? -(s.sp(2) / 2) - 3 : 0,
        top: 3,
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: s.accentColor,
      }}
    />
  );
}

/** Keeps each half of a "Start - End" range on one line, so a narrow date
 * column wraps only after the separator ("Jan 2019 -" / "Jun 2020"). Mirror
 * of the DOM `EditableDateRange`'s per-half `whitespace-nowrap`. */
const noBreakHalves = (range: string) =>
  range
    .split(" - ")
    .map((half) => half.replace(/ /g, "\u00A0"))
    .join(" - ");

/** Left date column (fixed 72pt = DOM `w-24`) + ruled body, shared by every
 * date-column entry. */
function dateColumnEntry(
  s: ResolvedPDFStyles,
  last: boolean,
  date: string | null,
  body: React.ReactNode
) {
  return (
    <View
      style={{
        flexDirection: "row",
        paddingBottom: last ? 0 : s.sp(6), // DOM `pb-2`
        gap: s.sp(8),
      }}
    >
      <View style={{ width: s.sp(72), flexShrink: 0 }}>
        {date ? (
          <Text
            style={{
              fontSize: s.smallFontSize,
              color: s.accentColor,
              textAlign: "right",
            }}
          >
            {noBreakHalves(date)}
          </Text>
        ) : null}
      </View>
      <View
        style={{
          flex: 1,
          borderLeftWidth: 1,
          borderLeftColor: borderTint(s.secondaryColor, "40"),
          paddingLeft: s.sp(8),
        }}
      >
        {body}
      </View>
    </View>
  );
}

/** Resolves which heading style a skill category label should mirror —
 * `headingSidebar` when Skills renders in a 2-column template's sidebar
 * column, else the template's main `heading`. Mirrors the DOM helper of the
 * same name in engine/sections.tsx. */
function skillsHeadingStyle(config: ResolvedTemplateConfig): HeadingStyle {
  const inSidebar = config.columns > 1 && config.sectionColumn?.skills === 0;
  return inSidebar ? config.headingSidebar : config.heading;
}

/** react-pdf Text style giving a skill category label the same typographic
 * character as the template's section headings, scaled down to subheading
 * size — bold always (set by the caller), plus a per-style accent. No serif
 * italic here: the label Text is already bold, and this app's registered
 * fonts don't ship a bold+italic variant (react-pdf then fails to resolve
 * the font entirely) — a full font-family swap to the serif heading font
 * would need importing from PDFTemplateEngine.tsx, which imports this file,
 * so plain bold is the simplification that avoids both problems. */
function pdfSkillLabelStyle(headingStyle: HeadingStyle) {
  switch (headingStyle) {
    case "uppercase":
      return { textTransform: "uppercase" as const, letterSpacing: 0.5 };
    default:
      return {};
  }
}

/** A run of skills sharing the same (optional) category, in first-seen order. */
export interface SkillGroup {
  category?: string;
  skills: Skill[];
}

/**
 * Groups skills by `category` in first-seen order; skills with no category
 * form a single trailing implicit group with no heading.
 */
export function groupSkills(skills: Skill[]): SkillGroup[] {
  const groups: SkillGroup[] = [];
  const byCategory = new Map<string, SkillGroup>();
  let uncategorized: SkillGroup | null = null;
  for (const skill of skills) {
    const category = skill.category?.trim();
    if (category) {
      const key = category.toLowerCase();
      let group = byCategory.get(key);
      if (!group) {
        group = { category, skills: [] };
        byCategory.set(key, group);
        groups.push(group);
      }
      group.skills.push(skill);
    } else {
      if (!uncategorized) uncategorized = { skills: [] };
      uncategorized.skills.push(skill);
    }
  }
  if (uncategorized) groups.push(uncategorized);
  return groups;
}

export type PDFSectionBuilderArgs = {
  resume: ResumeJSON;
  /** `column` is the resolved column from `buildSections` (0 = sidebar in a
   * 2-column template); optional so ad-hoc callers can omit it. */
  instance: { id: string; title: string; column?: 0 | 1 };
  styles: ResolvedPDFStyles;
  config: ResolvedTemplateConfig;
  /** Text width of the section's column, in pt. */
  width: number;
};

export type PDFSectionBuilder = (
  args: PDFSectionBuilderArgs
) => React.ReactNode;

/** One page-break unit of a `entryStyle: "table"` (bjet-professional) or
 * `"label-column"` (europass-classic) entry — react-pdf mirror of the DOM
 * `TableUnit` in engine/sections.tsx; see it for the layout. Used as
 * `splitEntry`'s `wrap` so bullets may break across pages: `head` carries
 * the title row/dates and top padding, `final` the bottom border/padding.
 * DOM ↔ PDF units: `p-1` = sp(3), `px-2` = sp(6), `pl-3` = sp(9), `w-20` =
 * sp(60), `min-w-[10.5em]` = 10.5 × meta size. */
function PdfTableUnit({
  s,
  variant,
  head,
  final,
  title,
  dates,
  label = "Details",
  children,
}: {
  s: ResolvedPDFStyles;
  variant: "boxed" | "label";
  head: boolean;
  final: boolean;
  title: React.ReactNode;
  dates: string | null;
  label?: string;
  /** Body; omit for an entry with no description/bullets. */
  children?: React.ReactNode;
}) {
  const borderColor = borderTint(s.secondaryColor, "40");
  const padY = {
    paddingTop: head ? s.sp(3) : 0,
    paddingBottom: final ? s.sp(3) : 0,
  };
  if (variant === "label") {
    return (
      <View style={{ flexDirection: "row" }}>
        <View
          style={{
            width: "22%",
            minWidth: s.smallFontSize * 10.5,
            flexShrink: 0,
            paddingHorizontal: s.sp(6),
            backgroundColor: withAlpha(s.secondaryColor, "14"),
            ...padY,
          }}
        >
          {head && dates ? (
            <Text
              style={{
                fontSize: s.smallFontSize,
                color: s.textColor,
                textAlign: "right",
              }}
            >
              {dates}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1, paddingLeft: s.sp(9), ...padY }}>
          {head ? title : null}
          {children}
        </View>
      </View>
    );
  }
  const tint = withAlpha(s.accentColor, "20");
  return (
    <View
      style={{
        borderColor,
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderTopWidth: head ? 1 : 0,
        borderBottomWidth: final ? 1 : 0,
      }}
    >
      {head ? (
        <View
          style={{
            flexDirection: "row",
            backgroundColor: tint,
            borderBottomWidth: children ? 1 : 0,
            borderBottomColor: borderColor,
          }}
        >
          <View style={{ flex: 1, padding: s.sp(3) }}>{title}</View>
          {dates ? (
            <View
              style={{
                flexShrink: 0,
                borderLeftWidth: 1,
                borderLeftColor: borderColor,
                padding: s.sp(3),
              }}
            >
              <Text
                style={{
                  fontSize: s.smallFontSize,
                  color: s.secondaryColor,
                  textAlign: "right",
                }}
              >
                {dates}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {children ? (
        <View style={{ flexDirection: "row" }}>
          <View
            style={{
              width: s.sp(60),
              flexShrink: 0,
              backgroundColor: tint,
              borderRightWidth: 1,
              borderRightColor: borderColor,
              paddingHorizontal: s.sp(3),
              ...padY,
            }}
          >
            {head ? (
              <Text
                style={{
                  fontSize: s.smallFontSize,
                  fontWeight: 700,
                  color: s.textColor,
                }}
              >
                {label}
              </Text>
            ) : null}
          </View>
          <View style={{ flex: 1, paddingHorizontal: s.sp(3), ...padY }}>
            {children}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** "Lead — sub" title line of a `PdfTableUnit` head. Mirror: `tableTitle`. */
function pdfTableTitle(
  s: ResolvedPDFStyles,
  lead: React.ReactNode,
  sub?: string
): React.ReactNode {
  return (
    <Text style={{ fontSize: s.fontSize, color: s.textColor }}>
      <Text style={{ fontWeight: 700, color: s.accentColor }}>{lead}</Text>
      {sub ? ` — ${sub}` : ""}
    </Text>
  );
}

/** Wraps a date-range Text in a tinted pill when `dateStyle === "badge"`.
 * `extra` carries row-mode layout (flexShrink/marginLeft) from the caller. */
function pdfDateNode({
  children,
  dateStyle,
  primaryColor,
  secondaryColor,
  smallFontSize,
  sp,
  extra,
}: {
  children: React.ReactNode;
  dateStyle: ResolvedTemplateConfig["dateStyle"];
  primaryColor: string;
  secondaryColor: string;
  smallFontSize: number;
  sp: (n: number) => number;
  extra?: Style;
}) {
  if (dateStyle === "badge") {
    return (
      <Text
        style={{
          fontSize: smallFontSize,
          color: primaryColor,
          backgroundColor: withAlpha(primaryColor, "1a"),
          borderRadius: 8,
          // DOM: `px-3 py-1` (sections.tsx `dateNode`).
          paddingVertical: sp(3),
          paddingHorizontal: sp(9),
          ...extra,
        }}
      >
        {children}
      </Text>
    );
  }
  return (
    <Text style={{ fontSize: smallFontSize, color: secondaryColor, ...extra }}>
      {children}
    </Text>
  );
}

/** Date node for a title+date row: shrink-proof, with a gap from the title,
 * but only in row mode (a 2-column sidebar stacks the date under the title). */
function rowDate(
  s: ResolvedPDFStyles,
  config: ResolvedTemplateConfig,
  children: React.ReactNode,
  stacked: boolean
) {
  return pdfDateNode({
    children,
    dateStyle: config.dateStyle,
    primaryColor: s.primaryColor,
    secondaryColor: s.secondaryColor,
    smallFontSize: s.smallFontSize,
    sp: s.sp,
    // DOM row is `gap-4` (12pt) between title block and date.
    extra: stacked ? undefined : { flexShrink: 0, marginLeft: s.sp(12) },
  });
}

/** Secondary line of a timeline / marker head: "Company · dates" on one
 * line (role + this = a 2-line head). `dateStyle: "badge"` swaps the " · "
 * for the tinted pill (a row View — nested Text can't pad). Mirror of the DOM
 * `metaWithDate` in engine/sections.tsx. */
function pdfMetaWithDate(
  s: ResolvedPDFStyles,
  config: ResolvedTemplateConfig,
  lead: React.ReactNode,
  date: string
) {
  if (config.dateStyle === "badge" && date) {
    return (
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: s.sp(6), // DOM `gap-x-2`
        }}
      >
        <Text style={{ fontSize: s.smallFontSize, color: s.secondaryColor }}>
          {lead}
        </Text>
        {pdfDateNode({
          children: date,
          dateStyle: "badge",
          primaryColor: s.primaryColor,
          secondaryColor: s.secondaryColor,
          smallFontSize: s.smallFontSize,
          sp: s.sp,
        })}
      </View>
    );
  }
  return (
    <Text style={{ fontSize: s.smallFontSize, color: s.secondaryColor }}>
      {lead}
      {date ? ` · ${date}` : ""}
    </Text>
  );
}

/** Stack the title block over the date only in a 2-column template's
 * sidebar (column 0); the main column fits one row. Mirror of the DOM
 * `isStackedHead`. */
const isStackedHead = (
  config: ResolvedTemplateConfig,
  column: 0 | 1 | undefined
) => config.columns > 1 && column === 0;

// ── PDF Section Builders ────────────────────────────────────────────────────
// Mirror of DOM section builders, but emit react-pdf Views/Texts instead of DOM nodes.
// Each builder handles one section type and is parameterized by instance.title.

const pdfSummary: PDFSectionBuilder = ({ resume, styles: s, config }) => {
  if (!resume.summary) return null;
  return (
    <View>{rich(resume.summary, s, { justify: config.justifyText })}</View>
  );
};

const pdfExperience: PDFSectionBuilder = ({
  resume,
  styles: s,
  config,
  instance,
}) => {
  const { fontSize, smallFontSize, accentColor, dateFormat } = s;
  const entryStyle = config.entryStyle;
  const stackedHead = isStackedHead(config, instance.column);
  if (resume.experience.length === 0) return null;
  const range = (exp: (typeof resume.experience)[number]) =>
    formatDateRange(exp.startDate, exp.endDate, dateFormat);

  if (entryStyle === "compact" || entryStyle === "credits") {
    return entries(resume.experience, s, (exp) =>
      splitEntry(
        exp.achievements,
        s,
        config,
        smallFontSize,
        (bullets) => (
          <>
            <Text style={{ fontSize, color: s.textColor }}>
              <Text style={{ fontWeight: 700, color: accentColor }}>
                {exp.role}
              </Text>
              {" — "}
              {exp.company}
              <Text
                style={{ fontSize: smallFontSize, color: s.secondaryColor }}
              >
                {"  ·  "}
                {range(exp)}
              </Text>
            </Text>
            {richBlock(exp.description, s, { fontSize: smallFontSize })}
            {bullets}
          </>
        ),
        (body) => <View>{body}</View>
      )
    );
  }

  if (
    entryStyle === "timeline" ||
    entryStyle === "marker" ||
    entryStyle === "date-column"
  ) {
    return entries(
      resume.experience,
      s,
      (exp, _i, last) => {
        const description = richBlock(exp.description, s, {
          marginTop: s.sp(1.5), // DOM `mt-0.5`
          marginBottom: exp.achievements.length > 0 ? s.sp(3) : 0,
        });
        if (entryStyle === "date-column") {
          return splitEntry(
            exp.achievements,
            s,
            config,
            fontSize,
            (bullets) => (
              <>
                <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
                  {exp.role}
                </Text>
                <Text
                  style={{ fontSize: smallFontSize, color: s.secondaryColor }}
                >
                  {exp.company}
                </Text>
                {description}
                {bullets}
              </>
            ),
            (body, edge) =>
              dateColumnEntry(
                s,
                last || !edge.final,
                edge.head ? range(exp) : null,
                body
              )
          );
        }
        const timeline = entryStyle === "timeline";
        return splitEntry(
          exp.achievements,
          s,
          config,
          fontSize,
          (bullets) => (
            <>
              <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
                {exp.role}
              </Text>
              {pdfMetaWithDate(s, config, exp.company, range(exp))}
              {description}
              {bullets}
            </>
          ),
          (body, edge) => (
            <View style={railBox(s, timeline, last || !edge.final)}>
              {edge.head ? railDot(s, timeline) : null}
              {body}
            </View>
          )
        );
      },
      isRailStyle(entryStyle)
    );
  }

  if (entryStyle === "table" || entryStyle === "label-column") {
    const variant = entryStyle === "label-column" ? "label" : "boxed";
    return entries(resume.experience, s, (exp) => {
      const hasBody = !!exp.description || exp.achievements.length > 0;
      return splitEntry(
        exp.achievements,
        s,
        config,
        fontSize,
        (bullets) => (
          <>
            {richBlock(exp.description, s, {
              marginBottom: exp.achievements.length > 0 ? s.sp(3) : 0,
            })}
            {bullets}
          </>
        ),
        (body, { head, final }) => (
          <PdfTableUnit
            s={s}
            variant={variant}
            head={head}
            final={final}
            title={pdfTableTitle(s, exp.role, exp.company)}
            dates={range(exp)}
          >
            {hasBody ? body : undefined}
          </PdfTableUnit>
        )
      );
    });
  }

  return entries(resume.experience, s, (exp) =>
    splitEntry(
      exp.achievements,
      s,
      config,
      fontSize,
      (bullets) => (
        <>
          <View
            style={{
              flexDirection: stackedHead ? "column" : "row",
              justifyContent: stackedHead ? undefined : "space-between",
              alignItems: "flex-start",
              marginBottom: s.sp(1.5), // DOM `mb-0.5`
            }}
          >
            {/* `flex: 1` only makes sense in row mode, to push the date to
                the right edge. In column mode (stackedHead) it sets
                flexBasis: 0 on a column-direction child with no explicit
                height, which react-pdf's Yoga layout collapses to zero
                height — the date node then renders at the same y as this
                block instead of below it. */}
            <View style={stackedHead ? undefined : { flex: 1 }}>
              <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
                {exp.role}
              </Text>
              <Text
                style={{ fontSize: smallFontSize, color: s.secondaryColor }}
              >
                {exp.company}
              </Text>
            </View>
            {rowDate(s, config, range(exp), stackedHead)}
          </View>
          {richBlock(exp.description, s, {
            justify: config.justifyText,
            marginBottom: exp.achievements.length > 0 ? s.sp(3) : 0,
          })}
          {bullets}
        </>
      ),
      (body) => <View>{body}</View>
    )
  );
};

/** Width a project entry's own layout (rail, date column, table cells) takes
 * from its title line, in pt. */
function titleInset(
  entryStyle: ResolvedTemplateConfig["entryStyle"],
  s: ResolvedPDFStyles,
  width: number
): number {
  const dateCell = s.smallFontSize * 10.5;
  switch (entryStyle) {
    case "timeline":
    case "marker":
      return s.sp(12);
    case "date-column":
      return s.sp(88) + 1;
    case "table":
      return dateCell + s.sp(12) + 3;
    case "label-column":
      return Math.max(width * 0.22, dateCell) + s.sp(9);
    default:
      return 0;
  }
}

const pdfProjects: PDFSectionBuilder = ({
  resume,
  styles: s,
  config,
  width,
}) => {
  const { fontSize, smallFontSize, accentColor, secondaryColor, dateFormat } =
    s;
  const entryStyle = config.entryStyle;
  if (resume.projects.length === 0) return null;
  type Proj = (typeof resume.projects)[number];
  const hasDates = (p: Proj) => !!(p.startDate || p.endDate);
  const range = (p: Proj) =>
    formatDateRange(p.startDate, p.endDate, dateFormat);
  const linkWidth = width - titleInset(entryStyle, s, width);
  const link = (p: Proj) => (p.url ? linkText(p.url, s, linkWidth) : null);
  const tech = (p: Proj) =>
    p.technologies.length > 0 ? (
      <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
        <Text style={{ fontWeight: 600 }}>{"Technologies: "}</Text>
        {p.technologies.join(", ")}
      </Text>
    ) : null;

  if (entryStyle === "credits") {
    return renderCreditsRows(
      s,
      resume.projects.map((proj) => ({
        title: proj.name,
        link: proj.url ?? undefined,
        venue: proj.technologies.join(", "),
        year: creditsYear(proj.startDate, proj.endDate),
        trailing: proj.description,
      })),
      width
    );
  }

  if (entryStyle === "compact") {
    return entries(resume.projects, s, (proj) => (
      <View>
        <Text style={{ fontSize, color: s.textColor }}>
          <Text style={{ fontWeight: 700, color: accentColor }}>
            {proj.name}
          </Text>
          {link(proj)}
          {proj.technologies.length > 0 &&
            `  ·  ${proj.technologies.join(", ")}`}
          {hasDates(proj) ? (
            <Text style={{ fontSize: smallFontSize, color: secondaryColor }}>
              {"  ·  "}
              {range(proj)}
            </Text>
          ) : null}
        </Text>
        {richBlock(proj.description, s, { fontSize: smallFontSize })}
      </View>
    ));
  }

  if (
    entryStyle === "timeline" ||
    entryStyle === "marker" ||
    entryStyle === "date-column"
  ) {
    return entries(
      resume.projects,
      s,
      (proj, _i, last) => {
        const description = richBlock(proj.description, s, {
          marginTop: s.sp(1.5), // DOM `mt-0.5`
          marginBottom: proj.technologies.length > 0 ? s.sp(3) : 0,
        });
        if (entryStyle === "date-column") {
          return dateColumnEntry(
            s,
            last,
            hasDates(proj) ? range(proj) : null,
            <>
              <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
                {proj.name}
                {link(proj)}
              </Text>
              {description}
              {tech(proj)}
            </>
          );
        }
        const timeline = entryStyle === "timeline";
        // Row View so a badge's padding takes space (DOM `flex`).
        const dateLine = hasDates(proj) ? (
          <View
            style={{
              flexDirection: "row",
              marginBottom: timeline ? s.sp(1.5) : 0, // DOM `mb-0.5`
            }}
          >
            {rowDate(s, config, range(proj), true)}
          </View>
        ) : null;
        return (
          <View style={railBox(s, timeline, last)}>
            {railDot(s, timeline)}
            {timeline ? dateLine : null}
            <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
              {proj.name}
              {link(proj)}
            </Text>
            {timeline ? null : dateLine}
            {description}
            {tech(proj)}
          </View>
        );
      },
      isRailStyle(entryStyle)
    );
  }

  if (entryStyle === "table" || entryStyle === "label-column") {
    const variant = entryStyle === "label-column" ? "label" : "boxed";
    return entries(resume.projects, s, (proj) => (
      <PdfTableUnit
        s={s}
        variant={variant}
        head
        final
        title={pdfTableTitle(
          s,
          <>
            {proj.name}
            {link(proj)}
          </>
        )}
        dates={hasDates(proj) ? range(proj) : null}
      >
        {proj.description || proj.technologies.length > 0 ? (
          <>
            {richBlock(proj.description, s, {
              marginBottom: proj.technologies.length > 0 ? s.sp(3) : 0,
            })}
            {tech(proj)}
          </>
        ) : undefined}
      </PdfTableUnit>
    ));
  }

  return entries(resume.projects, s, (proj) => (
    <View>
      {/* Date stacked under the name, as the DOM's standard project entry. */}
      <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
        {proj.name}
        {link(proj)}
      </Text>
      {hasDates(proj) ? (
        <View style={{ flexDirection: "row" }}>
          {rowDate(s, config, range(proj), true)}
        </View>
      ) : null}
      {richBlock(proj.description, s, {
        justify: config.justifyText,
        marginBottom: proj.technologies.length > 0 ? s.sp(3) : 0,
      })}
      {tech(proj)}
    </View>
  ));
};

/** Skills, one unbreakable View per pagination unit from `skillBlockSlices`
 * (shared with the DOM engine, so each unit is one DOM paginator block): the
 * whole section for `inline`/`table`/`columns` (`columns` lays it out as rows
 * of N categories inside that one View), one category for `chips`/`list`/`grid`. Multi-unit styles return an ARRAY
 * of nodes (not one Fragment) so `SectionGroup` can split a long skills list
 * across pages; units after the first carry the DOM's 6pt `mb-2` block gap as
 * marginTop, never marginBottom (see the section-gap note in
 * PDFTemplateEngine.tsx). */
const pdfSkills: PDFSectionBuilder = ({
  resume,
  instance,
  styles: s,
  config,
}) => {
  if (resume.skills.length === 0) return null;
  const groups = groupSkills(resume.skills);
  const column = instance.column;
  const units = skillBlockSlices(groups, config, column);
  const headingStyle = skillsHeadingStyle(config);
  const unitGap = (ui: number) => ({ marginTop: ui > 0 ? s.sp(6) : 0 });
  const proseStyle = {
    fontSize: s.smallFontSize,
    lineHeight: s.lineHeight,
    color: s.textColor,
  };
  const runInLabelStyle = {
    fontWeight: 700,
    color: s.primaryColor,
    ...pdfSkillLabelStyle(headingStyle),
  };

  const skillLabel = (category: string) => (
    <View style={{ marginBottom: s.sp(2) }}>
      <Text
        style={{
          fontSize: s.smallFontSize,
          fontWeight: 700,
          color: s.primaryColor,
          ...pdfSkillLabelStyle(headingStyle),
        }}
      >
        {category}
      </Text>
      {headingStyle === "accent-rule" && (
        <View
          style={{
            marginTop: s.sp(2),
            width: "20%",
            borderBottomWidth: 2,
            borderBottomColor: s.primaryColor,
          }}
        />
      )}
    </View>
  );

  /** Comma-separated names; primary skills bold. The comma sits INSIDE the
   * name's run and a plain " " run follows it: textkit gives a run's last
   * syllable a hyphen penalty (prints "-" at a line break) unless the next
   * syllable is exactly " ", so a run starting with "," left `name-` / `, next`. */
  const names = (skills: Skill[]) =>
    skills.map((skill, si) => {
      const last = si === skills.length - 1;
      const text = last ? skill.name : `${skill.name},`;
      return (
        <Text key={si}>
          {skill.tier === "primary" ? (
            <Text style={{ fontWeight: 700 }}>{text}</Text>
          ) : (
            text
          )}
          {last ? "" : " "}
        </Text>
      );
    });

  /** Label above the comma list (list, columns cells, grid in a sidebar). */
  const stacked = (group: SkillGroup) => (
    <View>
      {group.category ? skillLabel(group.category) : null}
      <Text style={proseStyle}>{names(group.skills)}</Text>
    </View>
  );

  if (config.skillStyle === "chips") {
    // One unbreakable node per category (DOM: one paginator block per
    // category) so a long chip list can start on the current page instead
    // of jumping whole to the next one.
    return groups.map((group, gi) => (
      <View key={gi} wrap={false} style={unitGap(gi)}>
        {group.category ? skillLabel(group.category) : null}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: s.sp(4.5),
          }}
        >
          {group.skills.map((skill, si) => (
            <Text
              key={si}
              style={{
                fontSize: s.smallFontSize,
                color: s.accentColor,
                backgroundColor: withAlpha(s.accentColor, "1a"),
                borderRadius: 8,
                paddingVertical: s.sp(1.5),
                paddingHorizontal: s.sp(3),
              }}
            >
              {skill.name}
            </Text>
          ))}
        </View>
      </View>
    ));
  }

  if (config.skillStyle === "inline") {
    // Run-in "Label: a, b, c", one prose line per category, 3pt apart (DOM
    // `gap-1`); the whole section is one unit.
    return (
      <View wrap={false}>
        {groups.map((group, gi) => (
          <Text
            key={gi}
            style={{ ...proseStyle, marginTop: gi > 0 ? s.sp(3) : 0 }}
          >
            {group.category ? (
              <Text style={runInLabelStyle}>{`${group.category}:`}</Text>
            ) : null}
            {group.category ? " " : ""}
            {names(group.skills)}
          </Text>
        ))}
      </View>
    );
  }

  if (config.skillStyle === "grid" && !skillGridStacked(config, column)) {
    // Label | value row: 25% label column (DOM `w-1/4 pr-2`), value wraps.
    // The label takes the body leading too so both first lines share a
    // baseline. No category → the value spans the row.
    return units.map((unit, ui) => (
      <View key={ui} wrap={false} style={unitGap(ui)}>
        {unit.map((group, gi) => (
          <View key={gi} style={{ flexDirection: "row" }}>
            {group.category ? (
              <View
                style={{ width: "25%", flexShrink: 0, paddingRight: s.sp(6) }}
              >
                <Text style={{ ...proseStyle, ...runInLabelStyle }}>
                  {group.category}
                </Text>
              </View>
            ) : null}
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>
              <Text style={proseStyle}>{names(group.skills)}</Text>
            </View>
          </View>
        ))}
      </View>
    ));
  }

  if (config.skillStyle === "columns") {
    // The whole section is one unit (DOM `grid grid-cols-N gap-x-4`), laid
    // out as rows of N equal cells; a short last row keeps its empty cells so
    // widths stay 1/N.
    const perRow = skillColumnsPerRow(config, column);
    const all = units[0] ?? [];
    const rows = Array.from(
      { length: Math.ceil(all.length / perRow) },
      (_, ri) => all.slice(ri * perRow, (ri + 1) * perRow)
    );
    return (
      <View wrap={false}>
        {rows.map((row, ri) => (
          <View
            key={ri}
            style={{
              marginTop: ri > 0 ? s.sp(6) : 0,
              flexDirection: "row",
              columnGap: s.sp(12),
            }}
          >
            {Array.from({ length: perRow }, (_, ci) => (
              <View
                key={ci}
                style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}
              >
                {row[ci] ? stacked(row[ci]) : null}
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }

  if (config.skillStyle === "list" || config.skillStyle === "grid") {
    // "list", and "grid" in a sidebar: stacked label above the list.
    return units.map((unit, ui) => (
      <View key={ui} wrap={false} style={unitGap(ui)}>
        {unit.map((group, gi) => (
          <React.Fragment key={gi}>{stacked(group)}</React.Fragment>
        ))}
      </View>
    ));
  }

  // config.skillStyle === "table" (bjet-professional): two ROWS per
  // category — a coloured label bar, then the skills underneath
  // — deliberately bespoke, not `PdfTableUnit` (the "table" entryStyle's
  // entry box), so the two stay independent.
  const borderColor = borderTint(s.secondaryColor, "40");
  const tint = withAlpha(s.accentColor, "20");
  return (
    <View wrap={false} style={{ borderWidth: 1, borderColor, borderRadius: 3 }}>
      {groups.length > 0 ? (
        groups.map((group, gi) => (
          <View
            key={gi}
            style={{
              borderBottomWidth: gi === groups.length - 1 ? 0 : 1,
              borderBottomColor: borderColor,
            }}
          >
            {group.category ? (
              <View style={{ backgroundColor: tint, padding: s.sp(4) }}>
                <Text
                  style={{
                    fontSize: s.smallFontSize,
                    fontWeight: 700,
                    color: s.primaryColor,
                    ...pdfSkillLabelStyle(headingStyle),
                  }}
                >
                  {group.category}
                </Text>
              </View>
            ) : null}
            <Text
              style={{
                fontSize: s.smallFontSize,
                lineHeight: s.lineHeight,
                padding: s.sp(4),
              }}
            >
              {group.skills.map((skill) => skill.name).join(", ")}
            </Text>
          </View>
        ))
      ) : (
        <Text style={{ fontSize: s.smallFontSize, padding: s.sp(4) }}>—</Text>
      )}
    </View>
  );
};

const pdfEducation: PDFSectionBuilder = ({
  resume,
  styles: s,
  config,
  instance,
}) => {
  const { fontSize, smallFontSize, accentColor, dateFormat } = s;
  const entryStyle = config.entryStyle;
  const stackedHead = isStackedHead(config, instance.column);
  if (resume.education.length === 0) return null;
  type Edu = (typeof resume.education)[number];
  const range = (e: Edu) => formatDateRange(e.startDate, e.endDate, dateFormat);
  const degree = (e: Edu) => `${e.degree}${e.field ? ` in ${e.field}` : ""}`;
  const gpaLine = (e: Edu) =>
    e.gpa ? (
      <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
        GPA: {e.gpa}
      </Text>
    ) : null;

  if (entryStyle === "compact" || entryStyle === "credits") {
    return entries(resume.education, s, (edu) => (
      <View>
        <Text style={{ fontSize, color: s.textColor }}>
          <Text style={{ fontWeight: 700, color: accentColor }}>
            {degree(edu)}
          </Text>
          {" — "}
          {edu.institution}
          <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
            {"  ·  "}
            {range(edu)}
            {edu.gpa ? `  ·  GPA: ${edu.gpa}` : ""}
          </Text>
        </Text>
        {richBlock(edu.description, s)}
      </View>
    ));
  }

  if (
    entryStyle === "timeline" ||
    entryStyle === "marker" ||
    entryStyle === "date-column"
  ) {
    return entries(
      resume.education,
      s,
      (edu, _i, last) => {
        if (entryStyle === "date-column") {
          return dateColumnEntry(
            s,
            last,
            range(edu),
            <>
              <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
                {degree(edu)}
              </Text>
              <Text
                style={{ fontSize: smallFontSize, color: s.secondaryColor }}
              >
                {edu.institution}
              </Text>
              {gpaLine(edu)}
              {richBlock(edu.description, s)}
            </>
          );
        }
        const timeline = entryStyle === "timeline";
        return (
          <View style={railBox(s, timeline, last)}>
            {railDot(s, timeline)}
            <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
              {degree(edu)}
            </Text>
            {pdfMetaWithDate(s, config, edu.institution, range(edu))}
            {gpaLine(edu)}
            {richBlock(edu.description, s)}
          </View>
        );
      },
      isRailStyle(entryStyle)
    );
  }

  if (entryStyle === "table" || entryStyle === "label-column") {
    const variant = entryStyle === "label-column" ? "label" : "boxed";
    return entries(resume.education, s, (edu) => (
      <PdfTableUnit
        s={s}
        variant={variant}
        head
        final
        title={pdfTableTitle(s, degree(edu), edu.institution)}
        dates={range(edu)}
      >
        {edu.gpa || edu.description ? (
          <>
            {gpaLine(edu)}
            {richBlock(edu.description, s)}
          </>
        ) : undefined}
      </PdfTableUnit>
    ));
  }

  return entries(resume.education, s, (edu) => (
    <View>
      <View
        style={{
          flexDirection: stackedHead ? "column" : "row",
          justifyContent: stackedHead ? undefined : "space-between",
          alignItems: "flex-start",
        }}
      >
        {/* See pdfExperience's identical comment above — `flex: 1` only
                belongs in row mode. */}
        <View style={stackedHead ? undefined : { flex: 1 }}>
          <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
            {degree(edu)}
          </Text>
          <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
            {edu.institution}
          </Text>
        </View>
        {rowDate(s, config, range(edu), stackedHead)}
      </View>
      {gpaLine(edu)}
      {richBlock(edu.description, s, { justify: config.justifyText })}
    </View>
  ));
};

const pdfCertifications: PDFSectionBuilder = ({ resume, styles: s, width }) => {
  const { fontSize, smallFontSize, accentColor } = s;
  if (resume.certifications.length === 0) return null;

  return entries(resume.certifications, s, (cert) => (
    <View>
      <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
        {cert.name}
      </Text>
      <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
        {cert.issuer}
        {" • "}
        {cert.date}
        {cert.url ? linkText(cert.url, s, width) : null}
      </Text>
    </View>
  ));
};

const pdfPublications: PDFSectionBuilder = ({ resume, styles: s, width }) => {
  const { fontSize, smallFontSize, lineHeight, accentColor } = s;
  const pubs = resume.publications ?? [];
  if (pubs.length === 0) return null;

  return entries(pubs, s, (pub) => (
    <View>
      <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
        {pub.title}
      </Text>
      <Text style={{ fontSize: smallFontSize, lineHeight, color: s.textColor }}>
        {pub.authors.join(", ")}
      </Text>
      <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
        {pub.venue}
        {" • "}
        {pub.date}
        {pub.doi ? `  •  DOI: ${pub.doi}` : ""}
        {pub.url ? linkText(pub.url, s, width) : null}
      </Text>
    </View>
  ));
};

const pdfLanguages: PDFSectionBuilder = ({ resume, styles: s, config }) => {
  const langs = resume.languages ?? [];
  if (langs.length === 0) return null;
  const dotsStyle = config.languageStyle === "dots";
  return (
    <View
      style={
        dotsStyle
          ? { flexDirection: "column", rowGap: s.sp(3) }
          : {
              flexDirection: "row",
              flexWrap: "wrap",
              columnGap: s.sp(12),
              rowGap: s.sp(3),
            }
      }
    >
      {langs.map((l, i) => {
        const level = dotsStyle
          ? parseLanguageLevel(l.proficiency ?? "")
          : null;
        // Unparseable proficiency renders exactly like the "text" style.
        if (level === null) {
          const label = languageLevelLabel(l.proficiency);
          const textStyle = {
            fontSize: s.fontSize,
            lineHeight: s.lineHeight,
            color: s.textColor,
          };
          return (
            <React.Fragment key={i}>
              {!dotsStyle && i > 0 ? <Text style={textStyle}>•</Text> : null}
              <Text style={textStyle}>
                {label ? `${l.name} (${label})` : l.name}
              </Text>
            </React.Fragment>
          );
        }
        return (
          <View
            key={i}
            style={{
              flexDirection: "row",
              alignItems: "center",
              columnGap: s.sp(6),
            }}
          >
            <Text
              style={{
                fontSize: s.fontSize,
                lineHeight: s.lineHeight,
                color: s.textColor,
              }}
            >
              {l.name}
            </Text>
            <View style={{ flexDirection: "row", columnGap: s.sp(3) }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <View
                  key={n}
                  style={{
                    width: s.sp(4.5),
                    height: s.sp(4.5),
                    borderRadius: s.sp(2.25),
                    backgroundColor:
                      n <= level
                        ? s.accentColor
                        : withAlpha(s.accentColor, "30"),
                  }}
                />
              ))}
            </View>
            <Text
              style={{ fontSize: s.smallFontSize, color: s.secondaryColor }}
            >
              {l.proficiency}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const pdfVolunteer: PDFSectionBuilder = ({
  resume,
  styles: s,
  config,
  instance,
  width,
}) => {
  const { fontSize, smallFontSize, accentColor, dateFormat } = s;
  const entryStyle = config.entryStyle;
  const stackedHead = isStackedHead(config, instance.column);
  const vols = resume.volunteer ?? [];
  if (vols.length === 0) return null;
  type Vol = (typeof vols)[number];
  const range = (v: Vol) => formatDateRange(v.startDate, v.endDate, dateFormat);

  if (entryStyle === "credits") {
    return renderCreditsRows(
      s,
      vols.map((v) => ({
        title: v.role,
        venue: v.organization,
        year: creditsYear(v.startDate, v.endDate),
        trailing: v.description,
      })),
      width
    );
  }

  if (entryStyle === "compact") {
    return entries(vols, s, (v) => (
      <View>
        <Text style={{ fontSize, color: s.textColor }}>
          <Text style={{ fontWeight: 700, color: accentColor }}>{v.role}</Text>
          {" — "}
          {v.organization}
          <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
            {"  ·  "}
            {range(v)}
          </Text>
        </Text>
        {richBlock(v.description, s, { fontSize: smallFontSize })}
      </View>
    ));
  }

  if (
    entryStyle === "timeline" ||
    entryStyle === "marker" ||
    entryStyle === "date-column"
  ) {
    return entries(
      vols,
      s,
      (v, _i, last) => {
        const description = richBlock(v.description, s, {
          marginTop: s.sp(1.5), // DOM `mt-0.5`
        });
        if (entryStyle === "date-column") {
          return dateColumnEntry(
            s,
            last,
            range(v),
            <>
              <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
                {v.role}
              </Text>
              <Text
                style={{ fontSize: smallFontSize, color: s.secondaryColor }}
              >
                {v.organization}
              </Text>
              {description}
            </>
          );
        }
        const timeline = entryStyle === "timeline";
        return (
          <View style={railBox(s, timeline, last)}>
            {railDot(s, timeline)}
            <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
              {v.role}
            </Text>
            {pdfMetaWithDate(s, config, v.organization, range(v))}
            {description}
          </View>
        );
      },
      isRailStyle(entryStyle)
    );
  }

  if (entryStyle === "table" || entryStyle === "label-column") {
    const variant = entryStyle === "label-column" ? "label" : "boxed";
    return entries(vols, s, (v) => (
      <PdfTableUnit
        s={s}
        variant={variant}
        head
        final
        title={pdfTableTitle(s, v.role, v.organization)}
        dates={range(v)}
      >
        {v.description ? <View>{rich(v.description, s)}</View> : undefined}
      </PdfTableUnit>
    ));
  }

  return entries(vols, s, (v) => (
    <View>
      <View
        style={{
          flexDirection: stackedHead ? "column" : "row",
          justifyContent: stackedHead ? undefined : "space-between",
          alignItems: "flex-start",
        }}
      >
        {/* See pdfExperience's identical comment above — `flex: 1` only
                belongs in row mode. */}
        <View style={stackedHead ? undefined : { flex: 1 }}>
          <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
            {v.role}
          </Text>
          <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
            {v.organization}
          </Text>
        </View>
        {rowDate(s, config, range(v), stackedHead)}
      </View>
      {richBlock(v.description, s, { justify: config.justifyText })}
    </View>
  ));
};

const pdfAwards: PDFSectionBuilder = ({ resume, styles: s }) => {
  const { fontSize, smallFontSize, accentColor } = s;
  const awardList = resume.awards ?? [];
  if (awardList.length === 0) return null;

  return entries(awardList, s, (award) => (
    <View>
      <Text style={{ fontSize, fontWeight: 700, color: accentColor }}>
        {award.title}
      </Text>
      <Text style={{ fontSize: smallFontSize, color: s.secondaryColor }}>
        {award.issuer}
        {" • "}
        {award.date}
      </Text>
      {richBlock(award.description, s)}
    </View>
  ));
};

const pdfHobbies: PDFSectionBuilder = ({ resume, styles: s }) => {
  const list = resume.hobbies ?? [];
  if (list.length === 0) return null;
  return (
    <Text
      style={{
        fontSize: s.fontSize,
        lineHeight: s.lineHeight,
        color: s.textColor,
      }}
    >
      {list.join(", ")}
    </Text>
  );
};

const pdfCustom: PDFSectionBuilder = ({
  resume,
  instance,
  styles: s,
  config,
}) => {
  const section = (resume.sectionLayout?.custom ?? []).find(
    (c) => c.id === instance.id
  );
  if (!section || section.items.length === 0) return null;

  return section.type === "text" ? (
    <View>
      {rich(section.items.join(" "), s, { justify: config.justifyText })}
    </View>
  ) : (
    bulletList(section.items, s, config)
  );
};

// ── PDF Section Registry ────────────────────────────────────────────────────
export const PDF_SECTION_REGISTRY: Record<string, PDFSectionBuilder> = {
  summary: pdfSummary,
  experience: pdfExperience,
  projects: pdfProjects,
  skills: pdfSkills,
  education: pdfEducation,
  certifications: pdfCertifications,
  publications: pdfPublications,
  languages: pdfLanguages,
  volunteer: pdfVolunteer,
  awards: pdfAwards,
  hobbies: pdfHobbies,
  custom: pdfCustom,
};
