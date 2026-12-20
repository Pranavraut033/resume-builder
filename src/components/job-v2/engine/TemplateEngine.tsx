"use client";

import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import React, { useEffect, useRef, useState } from "react";

import MeasurementContainer from "@/components/job/templates/shared/MeasurementContainer";
import ResumePage from "@/components/job/templates/shared/ResumePage";
import { TemplateRendererProps } from "@/components/job/templates/TemplateRenderer";
import { EditableItem } from "@/components/job-v2/resume/EditableItem";
import { EditableLink } from "@/components/job-v2/resume/EditableLink";
import { EditableText } from "@/components/job-v2/resume/EditableText";
import { useInlineEdit } from "@/components/job-v2/resume/InlineEditContext";
import { useToast } from "@/components/ui/ToastProvider";
import { useBlockPaginator } from "@/hooks/useBlockPaginator";
import useResolveCustomization from "@/hooks/useResolveCustomization";
import { compressImage, MAX_PHOTO_DATA_URL_LENGTH } from "@/lib/compressImage";
import { getPageDimensions } from "@/lib/pageDimensions";
import { setFitScale } from "@/lib/pdf/fitScale";
import { legacyToTheme } from "@/lib/theme/legacyToTheme";
import { HeadingStyle } from "@/types/customization";
import { getSectionLayout } from "@/types/resume";

import { buildSections } from "./buildSections";
import { EmptySectionPlaceholder } from "./EmptySectionPlaceholder";
import PageFillHint from "./PageFillHint";
import { photoDomStyle } from "./photoFrame";
import { isListSection, SECTION_REGISTRY } from "./sections";
import { resolveTemplateConfig } from "./templates";
import {
  Block,
  ResolvedTemplateConfig,
  SectionInstance,
  TemplateConfig,
} from "./types";

// Not a hook — just loops over registry builders. Named without a `use`
// prefix to avoid tripping react-hooks/rules-of-hooks despite the conditional
// call site below (2-column templates only build column 1 when present).
function buildColumnBlocks(
  instances: SectionInstance[],
  resume: TemplateEngineProps["resume"],
  theme: ReturnType<typeof useResolveCustomization>,
  edit: ReturnType<typeof useInlineEdit>,
  config: ResolvedTemplateConfig
): Block[] {
  const blocks: Block[] = [];
  for (const instance of instances) {
    const entry = SECTION_REGISTRY[instance.type];
    if (!entry) continue;
    const built = entry.dom({ resume, instance, theme, edit, config });
    // An empty list section builds no blocks, so it has no heading and no
    // "+ Add" either — offer a placeholder instead (profile canvas only).
    if (
      built.length === 0 &&
      edit.emptyPlaceholders &&
      isListSection(instance.type)
    )
      built.push({
        sectionKey: instance.type,
        node: (
          <EmptySectionPlaceholder
            section={instance.type}
            onAdd={edit.addItem}
          />
        ),
      });
    blocks.push(...built);
  }
  return blocks;
}

/**
 * Gap below block `i`: section→section 16px (`mb-4`), entry→entry 8px
 * (`mb-2`), none after a column's last block. `tight` blocks (timeline /
 * date-column) carry their own `pb-2` entry gap, so only the section boundary
 * adds the remaining 8px. Used by both the rendered pages and the off-screen
 * measurement pass — the paginator reads this margin back off the DOM, so the
 * two must agree.
 */
/** The same gap as a top margin, for a block that opens a page: react-pdf keeps
 * a View's `marginTop` at the top of a new page, so the DOM does too (and the
 * paginator counts it — see `groupBlocksIntoPages`). */
function pageTopGapClass(blocks: Block[], i: number): string {
  const gap = i > 0 ? blockGapClass(blocks, i - 1) : "";
  return gap === "mb-4" ? "mt-4" : gap === "mb-2" ? "mt-2" : "";
}

function blockGapClass(blocks: Block[], i: number): string {
  const next = blocks[i + 1];
  if (!next) return "";
  if (next.continuation) return "";
  const newSection = next.sectionKey !== blocks[i].sectionKey;
  if (blocks[i].tight) return newSection ? "mb-2" : "";
  return newSection ? "mb-4" : "mb-2";
}

interface TemplateEngineProps extends TemplateRendererProps {
  config: TemplateConfig;
}

/**
 * Replaces the 9 hand-coded DOM template components. A template is now just
 * a TemplateConfig (column layout + heading style); content comes from
 * buildSections() + SECTION_REGISTRY so every section type renders
 * identically across templates.
 */
export const TemplateEngine: React.FC<TemplateEngineProps> = ({
  resume,
  customization,
  config: rawConfig,
}) => {
  const config = resolveTemplateConfig(rawConfig);
  const theme = useResolveCustomization(customization);
  const {
    primaryColor,
    secondaryColor,
    textSize,
    metaSize,
    fontFamily,
    lineHeight,
    headingSize,
    nameSize,
    background,
    colorsTuple,
    spaceClass,
  } = theme;

  const { widthPx, heightPx, marginPx, contentHeightPx } = getPageDimensions(
    customization.pageFormat,
    customization.marginSize
  );

  // ── Column geometry ──────────────────────────────────────────────────────
  // Single source of truth for both the off-screen measurement containers
  // and the real rendered columns below — they must agree exactly, or
  // measured heights don't match what actually renders (see plan 1a).
  const outerPadX = marginPx; // page edge → column text
  const gutterX = marginPx * 0.35; // between the two columns
  const colWidthPx = (ratio: number) => ratio * widthPx;
  const [ratio0, ratio1] = config.columnRatio ?? [0.35, 0.65];

  const edit = useInlineEdit();
  const { pushToast } = useToast();
  const sectionLayout = getSectionLayout(resume);
  const headerHidden = sectionLayout.hidden.includes("header");

  const instances = buildSections(resume, config);
  const col0Instances = instances.filter((s) => s.column === 0);
  const col1Instances = instances.filter((s) => s.column === 1);

  // Per-section heading-style overrides — see ThemeCustomizationPanel's
  // "Heading Style" control. Layered on top of the scalar-resolved `theme`
  // above rather than rearchitecting theme resolution onto ThemeConfig.
  const perSectionTheme = legacyToTheme(customization).perSection;

  const headingClassFor = (style: HeadingStyle) => {
    switch (style) {
      case "uppercase":
        return "uppercase tracking-wide";
      case "bar":
        return "border-l-4 pl-2";
      case "serif":
        return "font-serif italic";
      case "plain":
        return "";
      case "accent-rule":
        return "border-b-2 pb-1";
      case "accent-lead":
        return "";
      // "gutter" only lays out as a gutter in a single-column template (see
      // `gutterActive`); everywhere else it falls back to "rule-above".
      case "gutter":
      case "rule-above":
        return "border-t pt-2 uppercase tracking-widest";
      case "boxed":
        return "border px-2 py-1 uppercase tracking-wider text-center";
      default:
        return "border-b pb-1";
    }
  };

  const headingStyle: React.CSSProperties = config.headingSmallCaps
    ? { fontVariant: "small-caps" }
    : {};

  const isHeadingCentered = config.headingAlign === "center";

  // "gutter" headings only mean something in a single-column template; a
  // 2-column template (or a sidebar heading) falls back to "rule-above".
  const gutterActive = config.columns === 1 && config.heading === "gutter";

  // `columnIndex` picks `headingSidebar` over `heading` for column-0
  // sections of a 2-column template (e.g. creative-modern's bordered
  // sidebar headings vs. its plain main-column headings).
  const sectionHeadingNode = (
    instance: SectionInstance | undefined,
    columnIndex: 0 | 1
  ) => {
    if (!instance) return null;
    const override = perSectionTheme?.[instance.id];
    const canAdd = edit.editable && isListSection(instance.id);
    // A `sidebarFill: "solid"` sidebar (tech-sidebar) forces its heading text/
    // border to `theme.backgroundColor` so it reads light-on-dark instead of
    // the usual primary/secondary colors, which would be illegible.
    const isSolidSidebarColumn =
      config.columns === 2 &&
      columnIndex === 0 &&
      config.sidebarFill === "solid";
    const baseStyle =
      config.columns === 2 && columnIndex === 0
        ? config.headingSidebar
        : config.heading;
    const requestedStyle = override?.headingStyle ?? baseStyle;
    // Gutter label: secondary (meta) size, bold, uppercase, letter-spaced,
    // heading colour, wrapping between words only. Lives in the left 16%
    // column built by `gutterBlock`; the rule above is drawn there too.
    if (gutterActive) {
      return (
        <h2
          className={`${metaSize} group/heading mt-0 flex flex-col items-start font-bold tracking-wide uppercase`}
          style={{ color: override?.color ?? primaryColor }}
        >
          <span>{instance.title}</span>
          {canAdd && (
            <button
              onClick={() =>
                isListSection(instance.id) && edit.addItem(instance.id)
              }
              aria-label={`Add ${instance.title} entry`}
              className="text-agent-on-surface-variant hover:bg-agent-primary-container hover:text-agent-on-primary-container -mx-2 rounded-full px-2 py-1 text-xs font-medium normal-case opacity-0 transition-all duration-150 group-hover/heading:opacity-100"
            >
              + Add
            </button>
          )}
        </h2>
      );
    }
    // Outside a single-column template "gutter" falls back to "rule-above".
    const resolvedStyle =
      requestedStyle === "gutter" ? "rule-above" : requestedStyle;
    const isAccentLead = resolvedStyle === "accent-lead";
    const headingColor = isSolidSidebarColumn
      ? theme.backgroundColor
      : (override?.color ?? primaryColor);
    const borderColor = isSolidSidebarColumn
      ? theme.backgroundColor + "60"
      : resolvedStyle === "accent-rule"
        ? theme.accentColor
        : resolvedStyle === "rule-above" || resolvedStyle === "boxed"
          ? (override?.color ?? secondaryColor + "60")
          : resolvedStyle === "bar"
            ? (override?.color ?? primaryColor)
            : (override?.color ?? secondaryColor);
    return (
      <h2
        className={`${headingSize} group/heading mt-0 mb-1.5 flex items-center gap-2 font-semibold ${isHeadingCentered ? "justify-center text-center" : "justify-between"} ${headingClassFor(resolvedStyle)}`}
        style={{
          color: headingColor,
          borderColor,
          ...headingStyle,
        }}
      >
        {isAccentLead ? (
          <>
            <span
              style={{
                color: isSolidSidebarColumn
                  ? theme.backgroundColor
                  : theme.textColor,
              }}
            >
              <span
                style={{
                  color: isSolidSidebarColumn
                    ? theme.backgroundColor
                    : theme.accentColor,
                }}
              >
                {instance.title.slice(0, 3)}
              </span>
              {instance.title.slice(3)}
            </span>
            <span
              aria-hidden
              className="h-px flex-1"
              style={{
                backgroundColor: isSolidSidebarColumn
                  ? theme.backgroundColor + "60"
                  : theme.textColor + "33",
              }}
            />
          </>
        ) : (
          <span>{instance.title}</span>
        )}
        {canAdd && (
          <button
            onClick={() =>
              isListSection(instance.id) && edit.addItem(instance.id)
            }
            aria-label={`Add ${instance.title} entry`}
            className="text-agent-on-surface-variant hover:bg-agent-primary-container hover:text-agent-on-primary-container -my-1 rounded-full px-2 py-1 text-xs font-medium opacity-0 transition-all duration-150 group-hover/heading:opacity-100"
          >
            + Add
          </button>
        )}
      </h2>
    );
  };

  // Gutter layout (single column): a section's first block is the label in a
  // 16% left column beside the content in the other 84%, under a full-width
  // hairline — one paginator block, so a label is never orphaned. Later
  // blocks of the section carry no label and are indented by the gutter.
  const gutterBlock = (
    isNewSection: boolean,
    instance: SectionInstance | undefined,
    content: React.ReactNode
  ) =>
    isNewSection ? (
      <div
        className="border-t pt-2"
        style={{
          borderTopWidth: "0.5pt",
          borderColor: theme.textColor + "55",
        }}
      >
        <div className="flex">
          <div className="w-[16%] shrink-0 pr-2">
            {sectionHeadingNode(instance, 0)}
          </div>
          <div className="w-[84%] min-w-0">{content}</div>
        </div>
      </div>
    ) : (
      <div className="pl-[16%]">{content}</div>
    );

  // A `sidebarFill: "solid"` sidebar (tech-sidebar) inverts to light-on-dark
  // via `color: sidebarTextColor` on the column's own div below, which only
  // covers text that inherits color. Section builders that set `secondaryColor`/
  // `accentColor` explicitly (category labels, degree/institution, bullet
  // glyphs, dates) override that inheritance and render their normal
  // light-background colors on the dark fill instead — illegible. Since every
  // builder reads color off the `theme` object passed in, substituting a
  // theme with those fields mapped to `backgroundColor` for column 0 fixes
  // every builder at once, mirroring the PDF engine's `sidebarStyles`.
  const sidebarTheme =
    config.sidebarFill === "solid"
      ? {
          ...theme,
          secondaryColor: theme.backgroundColor,
          accentColor: theme.backgroundColor,
          textColor: theme.backgroundColor,
        }
      : theme;

  const col0Blocks = buildColumnBlocks(
    col0Instances,
    resume,
    sidebarTheme,
    edit,
    config
  );
  const col1Blocks =
    config.columns === 2
      ? buildColumnBlocks(col1Instances, resume, theme, edit, config)
      : [];

  const instanceFor = (sectionKey: string, list: SectionInstance[]) =>
    list.find((i) => i.id === sectionKey);

  // ── Header measurement ───────────────────────────────────────────────────
  const headerRef = useRef<HTMLDivElement | null>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    // The space the header takes on the page: its border box (padding +
    // border, which `contentRect` omits) plus its `margin-bottom` (which can
    // collapse out of the wrapper `el`, so it's read off the <header> itself).
    // offsetHeight, not getBoundingClientRect: the canvas scales the document
    // with a CSS transform, which the rect would include.
    const measure = () => {
      const header = el.firstElementChild as HTMLElement | null;
      if (!header) return 0;
      const margin = parseFloat(getComputedStyle(header).marginBottom) || 0;
      return header.offsetHeight + margin;
    };
    const obs = new ResizeObserver(() => setHeaderHeight(measure()));
    obs.observe(el);
    setHeaderHeight(measure());
    return () => obs.disconnect();
  }, []);

  // ── Per-page height budget ───────────────────────────────────────────────
  // Must match the *actual* usable height of the page box (see plan 1b) —
  // page 0 additionally loses the header + its own margin/padding, later
  // pages don't. `pageContentHeight` below is the page-N value (what every
  // page after the first can hold); `firstPageReserved` is how much less
  // page 0 can hold on top of that.
  // Same vertical geometry as the PDF (PDFTemplateEngine.tsx): the full page
  // margin top and bottom on EVERY page, columns flush under the header on
  // page 0. With `headerSpan: "main"` only the main column holds the header.
  const columnPageContentHeight = contentHeightPx;
  const columnFirstPageReserved = headerHeight;
  const sidebarFirstPageReserved =
    config.columns === 2 && config.headerSpan === "main" ? 0 : headerHeight;

  // ── "Fit to one page" ────────────────────────────────────────────────────
  // `fitScaleForBudget` lags one render behind (like `headerHeight` above):
  // it's derived from the *previous* commit's measured column totals and fed
  // into this render's paginator budget below, which is what actually lets
  // the paginator bin every block onto page 1. `fitScale` (the value used for
  // the zoom style + PDF store) is computed synchronously from this render's
  // freshly measured totals, so the visible zoom updates as soon as possible.
  const fitToPage = Boolean(customization.fitToPage);
  const [fitScaleForBudget, setFitScaleForBudget] = useState(1);

  const col0 = useBlockPaginator({
    count: col0Blocks.length,
    pageContentHeight: columnPageContentHeight / fitScaleForBudget,
    firstPageReserved: sidebarFirstPageReserved,
  });
  const col1 = useBlockPaginator({
    count: col1Blocks.length,
    pageContentHeight: columnPageContentHeight / fitScaleForBudget,
    firstPageReserved: columnFirstPageReserved,
  });

  const page0Budget = columnPageContentHeight - columnFirstPageReserved;
  const measuredTotalHeight = Math.max(col0.totalHeight, col1.totalHeight);
  const fitScale =
    fitToPage && col0.measured && col1.measured && measuredTotalHeight > 0
      ? Math.max(0.6, Math.min(1, page0Budget / measuredTotalHeight))
      : 1;

  useEffect(() => {
    setFitScaleForBudget(fitScale);
  }, [fitScale]);

  useEffect(() => {
    setFitScale(fitScale);
  }, [fitScale]);

  const sortableIds = [...col0Blocks, ...col1Blocks]
    .filter((b) => isListSection(b.sectionKey) && b.itemIndex !== undefined)
    .flatMap((b) => [
      `${b.sectionKey}-${b.itemIndex}`,
      ...(b.pair?.secondIndex !== undefined
        ? [`${b.sectionKey}-${b.pair.secondIndex}`]
        : []),
    ]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const handleItemDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const parse = (raw: string | number) => {
      const s = String(raw);
      const dash = s.lastIndexOf("-");
      return { section: s.slice(0, dash), index: Number(s.slice(dash + 1)) };
    };
    const from = parse(active.id);
    const to = parse(over.id);
    if (from.section !== to.section || !isListSection(from.section)) return;
    edit.moveItem(from.section, from.index, to.index);
  };

  // ── Header style branch ──────────────────────────────────────────────────
  // "band"/"gradient" fill the header with color and put text in
  // backgroundColor (colour-block header); "split" fills only its left
  // (name/headline) block the same way, its right (contact) block stays
  // tinted-not-filled; the others vary border/alignment only — content
  // structure stays identical.
  const headerVariant = config.header;
  const isBand = headerVariant === "band";
  const isGradient = headerVariant === "gradient";
  const isCentered = headerVariant === "centered";
  const isLeftAccent = headerVariant === "left-accent";
  const isMinimal = headerVariant === "minimal";
  const isPlain = headerVariant === "plain";
  const isBoxed = headerVariant === "boxed";
  const isSplit = headerVariant === "split";
  const isOverline = headerVariant === "overline";
  const isPhotoRight = headerVariant === "photo-right";
  const isFilled = isBand || isGradient;

  const headerNameColor =
    isFilled || isSplit ? theme.backgroundColor : primaryColor;
  const headerHeadlineColor =
    isFilled || isSplit ? theme.backgroundColor : theme.accentColor;
  const headerContactColor = isFilled ? theme.backgroundColor : secondaryColor;

  // Header → first section is 16px (12pt) for every variant. Variants with a
  // bottom rule (centered, underline) split it 8px padding + 8px margin
  // (6pt + 6pt, PDF `sp(6)` + `sp(6)`); the rest are all margin. Overline
  // draws no rule — the PDF never did.
  const isBottomRuled =
    !isFilled &&
    !isLeftAccent &&
    !isPlain &&
    !isBoxed &&
    !isSplit &&
    !isMinimal &&
    !isPhotoRight &&
    !isOverline;
  // Filled/split padding derives from the page margin, the same formula as
  // the PDF (`marginPt * 0.6` top/sides + `* 0.3` bottom for filled, `* 0.5`
  // for each split block). Full literal class strings so Tailwind sees them.
  const marginKey =
    customization.marginSize === "narrow" || customization.marginSize === "wide"
      ? customization.marginSize
      : "normal";
  const filledPadClass = {
    narrow: "px-page-fill-narrow pt-page-fill-narrow pb-page-fill-end-narrow",
    normal: "px-page-fill-normal pt-page-fill-normal pb-page-fill-end-normal",
    wide: "px-page-fill-wide pt-page-fill-wide pb-page-fill-end-wide",
  }[marginKey];
  const splitPadClass = {
    narrow: "p-page-split-narrow",
    normal: "p-page-split-normal",
    wide: "p-page-split-wide",
  }[marginKey];
  const headerWrapperClassName = [
    isBottomRuled || isPhotoRight ? "mb-2 pb-2" : "mb-4",
    isPhotoRight && "border-b",
    isCentered && "text-center",
    isFilled && `${filledPadClass} rounded-md`,
    isLeftAccent && "border-l-4 pl-4",
    isBoxed && "rounded-md border p-4",
    isSplit && "overflow-hidden rounded-md",
    isBottomRuled && "border-b-2",
  ]
    .filter(Boolean)
    .join(" ");

  const nameWeightClass =
    config.nameWeight === "light"
      ? "font-light"
      : config.nameWeight === "normal"
        ? "font-normal"
        : "font-bold";

  const photoDataUrl = resume.header.photoDataUrl;
  const photoShape = config.photoShape;
  const photoFrameStyle = config.photoFrame;
  // photo-right is a 4:5 portrait box (96x120px = 72x90pt); the corner radius
  // follows its short side.
  const photoSizePx = isPhotoRight ? 96 : 80;
  const photoFrameColor = isFilled ? theme.backgroundColor : primaryColor;
  const photoStyle = photoDomStyle(
    photoShape,
    photoFrameStyle,
    photoSizePx,
    photoFrameColor
  );
  // Only a real photo takes header width. The edit-only upload control floats
  // in the header's corner (below) so the editor header wraps exactly like
  // the export, where there is no placeholder.
  const photoNode = photoDataUrl && (
    <div className="relative shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element -- ponytail: photoDataUrl is a base64 data: URL, not a next/image-optimizable remote asset */}
      <img
        src={photoDataUrl}
        alt=""
        className={
          isPhotoRight ? "h-30 w-24 object-cover" : "h-20 w-20 object-cover"
        }
        style={photoStyle}
      />
      {edit.editable && (
        <button
          onClick={() => edit.updateHeader({ photoDataUrl: null })}
          aria-label="Remove photo"
          className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs leading-none text-white"
        >
          ×
        </button>
      )}
    </div>
  );
  const photoUpload = !photoDataUrl && edit.editable && (
    <label className="bg-agent-surface text-agent-on-surface-variant hover:bg-agent-primary-container absolute top-1 right-1 z-10 cursor-pointer rounded-full border border-dashed px-2 py-0.5 text-xs opacity-0 transition-opacity group-hover/header:opacity-100 focus-within:opacity-100">
      + Photo
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // allow re-selecting the same file
          if (!file) return;
          try {
            const dataUrl = await compressImage(file);
            if (dataUrl.length > MAX_PHOTO_DATA_URL_LENGTH) {
              pushToast({
                title: "Photo too large",
                description:
                  "Even compressed, this photo is too large to store. Try a smaller or simpler image.",
                variant: "error",
              });
              return;
            }
            edit.updateHeader({ photoDataUrl: dataUrl });
          } catch {
            pushToast({
              title: "Couldn't process photo",
              description: "That file couldn't be read as an image.",
              variant: "error",
            });
          }
        }}
      />
    </label>
  );

  // Factored so "split" (two-tone) can compose them into two side-by-side
  // blocks instead of the single name/headline/contact stack every other
  // header variant uses — same EditableText/EditableLink fields either way,
  // just rearranged, so editability parity holds across variants.
  const nameNode = (
    <h1
      className={`mb-1 ${nameSize} ${nameWeightClass} leading-tight`}
      style={{ color: headerNameColor }}
    >
      <EditableText
        value={resume.header.name}
        onCommit={(v) => edit.updateHeader({ name: v })}
        placeholder="Your Name"
      />
    </h1>
  );

  const headlineNode = (resume.header.headline || edit.editable) && (
    <div
      className={`${textSize} ${lineHeight} mb-1 font-medium`}
      style={{ color: headerHeadlineColor }}
    >
      <EditableText
        value={resume.header.headline || ""}
        onCommit={(v) => edit.updateHeader({ headline: v })}
        placeholder="Professional headline"
      />
    </div>
  );

  // One wrapping row with "•" separators, same field order as the PDF's
  // `ContactLine` (PDFTemplateEngine.tsx) so header height — and therefore
  // page breaks — match the export.
  const h = resume.header;
  const contactField = (
    key: keyof typeof h,
    placeholder: string,
    link = false
  ): { key: string; node: React.ReactNode } | null => {
    const value = (h[key] as string | null) ?? "";
    if (!value && !edit.editable) return null;
    return {
      key,
      node: link ? (
        <EditableLink
          href={value}
          onCommit={(v) => edit.updateHeader({ [key]: v })}
          placeholder={placeholder}
          className="hover:underline"
        />
      ) : (
        <EditableText
          value={value}
          onCommit={(v) => edit.updateHeader({ [key]: v })}
          placeholder={placeholder}
        />
      ),
    };
  };
  const contactItems = [
    contactField("email", "email@example.com"),
    contactField("phone", "Phone"),
    contactField("location", "Location"),
    contactField("linkedin", "LinkedIn URL", true),
    contactField("github", "GitHub URL", true),
    contactField("website", "Website URL", true),
    contactField("workAuthorization", "Work authorization"),
    contactField("nationality", "Nationality"),
    contactField("dateOfBirth", "Date of birth"),
  ].filter((i): i is { key: string; node: React.ReactNode } => i !== null);

  // photo-right: labelled details table instead of the "•" contact row —
  // right-aligned meta-size labels in a fixed 75px (56pt) column, body-size
  // values. Same fields/links as the contact row (`contactField`), plus a row
  // only when it has a value (or the editor is open).
  const detailRows = (
    [
      ["Email", contactField("email", "email@example.com")],
      ["Phone", contactField("phone", "Phone")],
      ["Location", contactField("location", "Location")],
      ["Website", contactField("website", "Website URL", true)],
      ["LinkedIn", contactField("linkedin", "LinkedIn URL", true)],
      ["GitHub", contactField("github", "GitHub URL", true)],
      ["Nationality", contactField("nationality", "Nationality")],
      ["Born", contactField("dateOfBirth", "Date of birth")],
      ["Work auth.", contactField("workAuthorization", "Work authorization")],
    ] as [string, ReturnType<typeof contactField>][]
  ).filter(
    (r): r is [string, { key: string; node: React.ReactNode }] => r[1] !== null
  );
  const detailsTableNode = (
    <div className={`${lineHeight} mt-1 flex flex-col`}>
      {detailRows.map(([label, field]) => (
        <div key={field.key} className="flex items-baseline gap-2">
          <span
            className={`w-[75px] shrink-0 text-right ${metaSize}`}
            style={{ color: secondaryColor }}
          >
            {label}
          </span>
          <span className={`min-w-0 break-all ${textSize}`}>{field.node}</span>
        </div>
      ))}
    </div>
  );

  const contactBlockNode = (
    <div
      className={`flex flex-wrap items-baseline ${metaSize} ${lineHeight} ${isCentered ? "justify-center" : ""}`}
      style={{ color: headerContactColor }}
    >
      {contactItems.map((item, i) => (
        <span key={item.key} className="inline-flex min-w-0 items-baseline">
          {i > 0 && (
            <span aria-hidden className="mx-[0.4em]">
              •
            </span>
          )}
          <span className="min-w-0 break-all">{item.node}</span>
        </span>
      ))}
    </div>
  );

  // "split" contact block: one item per line, no "•" separators; items wrap
  // at word boundaries (the PDF does the same, truncating only if one item
  // is wider than the block).
  const splitContactBlockNode = (
    <div
      className={`flex flex-col items-start ${metaSize} ${lineHeight}`}
      style={{ color: headerContactColor }}
    >
      {contactItems.map((item) => (
        <span key={item.key} className="min-w-0 break-words">
          {item.node}
        </span>
      ))}
    </div>
  );

  const headerNode = headerHidden ? null : (
    <header
      className={`group/header relative ${headerWrapperClassName}`}
      style={{
        borderColor: isLeftAccent
          ? theme.accentColor
          : isBoxed || isPhotoRight
            ? secondaryColor + "40"
            : primaryColor,
        ...(isBand ? { backgroundColor: primaryColor } : {}),
        ...(isGradient
          ? {
              background: `linear-gradient(135deg, ${primaryColor}, ${theme.accentColor})`,
            }
          : {}),
      }}
    >
      {photoUpload}
      {isSplit ? (
        <div className="flex flex-wrap">
          {/* Photo sits in the filled name block so the contact column keeps
              its full width for long emails/URLs — PDF mirrors this. */}
          <div
            className={`flex w-11/20 items-center gap-4 ${splitPadClass}`}
            style={{ backgroundColor: primaryColor }}
          >
            {photoNode}
            <div className="flex min-w-0 flex-1 flex-col justify-center">
              {nameNode}
              {headlineNode}
            </div>
          </div>
          <div
            className={`flex w-9/20 items-center ${splitPadClass}`}
            style={{ backgroundColor: theme.accentColor + "1a" }}
          >
            <div className="min-w-0 flex-1">{splitContactBlockNode}</div>
          </div>
        </div>
      ) : (
        // Centered: the photo sits beside the centered stack (not above it),
        // same row as every other variant — PDF mirrors this. photo-right:
        // left stack (flex-1) + photo at the top-right, no rule/fill.
        <div
          className={`flex gap-4 ${isCentered ? "items-center" : "items-start justify-between"}`}
        >
          <div className="min-w-0 flex-1">
            {isOverline ? (
              <>
                {headlineNode}
                {nameNode}
              </>
            ) : (
              <>
                {nameNode}
                {headlineNode}
              </>
            )}
            {isBoxed && (
              <hr
                className="my-2"
                style={{ borderColor: secondaryColor + "40" }}
              />
            )}
            {isPhotoRight ? detailsTableNode : contactBlockNode}
          </div>
          {photoNode}
        </div>
      )}
    </header>
  );

  const renderColumnBlocks = (
    blocks: Block[],
    instances: SectionInstance[],
    indices: number[],
    prevLastSection: string,
    columnIndex: 0 | 1
  ) => {
    let currentSection = prevLastSection;
    return indices.map((idx, i) => {
      const block = blocks[idx];
      if (!block) return null; // stale index while blocks rebuild after an edit
      const isNewSection = block.sectionKey !== currentSection;
      currentSection = block.sectionKey;
      const reorderable =
        edit.editable &&
        isListSection(block.sectionKey) &&
        block.itemIndex !== undefined;
      // Rule between consecutive sections (academic-serif) — never above the
      // first heading rendered on a page, so pages never open with a stray line.
      const showDivider = config.sectionDivider && isNewSection && i !== 0;
      const itemControls = (
        itemIndex: number,
        node: React.ReactNode
      ): React.ReactNode => (
        <EditableItem
          id={`${block.sectionKey}-${itemIndex}`}
          label={
            instanceFor(block.sectionKey, instances)?.title ?? block.sectionKey
          }
          onDelete={() =>
            edit.removeItem(
              block.sectionKey as Parameters<typeof edit.removeItem>[0],
              itemIndex
            )
          }
        >
          {node}
        </EditableItem>
      );
      const body =
        reorderable && block.pair ? (
          // Credits two-up: each cell is its own sortable item.
          <div className="grid grid-cols-2 gap-x-4">
            <div className="min-w-0">
              {itemControls(block.itemIndex as number, block.pair.first)}
            </div>
            {block.pair.second !== undefined &&
              block.pair.secondIndex !== undefined && (
                <div className="min-w-0">
                  {itemControls(block.pair.secondIndex, block.pair.second)}
                </div>
              )}
          </div>
        ) : reorderable ? (
          <EditableItem
            id={`${block.sectionKey}-${block.itemIndex}`}
            label={
              instanceFor(block.sectionKey, instances)?.title ??
              block.sectionKey
            }
            onDelete={() =>
              edit.removeItem(
                block.sectionKey as Parameters<typeof edit.removeItem>[0],
                block.itemIndex as number
              )
            }
          >
            {block.node}
          </EditableItem>
        ) : (
          block.node
        );

      return (
        <div
          key={idx}
          className={`${blockGapClass(blocks, idx)} ${i === 0 ? pageTopGapClass(blocks, idx) : ""}`}
        >
          {showDivider && (
            <hr
              className="mb-4"
              style={{ borderColor: secondaryColor + "30" }}
            />
          )}
          {gutterActive ? (
            gutterBlock(
              isNewSection,
              instanceFor(block.sectionKey, instances),
              body
            )
          ) : (
            <>
              {isNewSection &&
                sectionHeadingNode(
                  instanceFor(block.sectionKey, instances),
                  columnIndex
                )}
              {body}
            </>
          )}
        </div>
      );
    });
  };

  const justifyClass = config.justifyText ? "text-justify" : undefined;

  // Header always measures at full page width — it renders full-width on the
  // page regardless of column count, so this must not use the col0 width.
  const headerMeasurement = (
    <MeasurementContainer widthPx={widthPx}>
      <div
        className={spaceClass}
        style={{ padding: marginPx, paddingBottom: 0 }}
      >
        <div ref={headerRef}>{headerNode}</div>
      </div>
    </MeasurementContainer>
  );

  const measurement = (
    <MeasurementContainer
      widthPx={config.columns === 2 ? colWidthPx(ratio0) : widthPx}
    >
      <div
        className={`${spaceClass} ${justifyClass ?? ""}`}
        style={
          config.columns === 2
            ? { paddingLeft: outerPadX, paddingRight: gutterX }
            : { paddingLeft: outerPadX, paddingRight: outerPadX }
        }
      >
        {col0Blocks.map((block, i) => {
          const isNewSection =
            i === 0 || col0Blocks[i - 1].sectionKey !== block.sectionKey;
          return (
            <div
              key={i}
              ref={col0.setRef(i)}
              className={blockGapClass(col0Blocks, i)}
            >
              {config.sectionDivider && isNewSection && i !== 0 && (
                <hr className="mb-4" />
              )}
              {gutterActive ? (
                gutterBlock(
                  isNewSection,
                  instanceFor(block.sectionKey, col0Instances),
                  block.node
                )
              ) : (
                <>
                  {isNewSection &&
                    sectionHeadingNode(
                      instanceFor(block.sectionKey, col0Instances),
                      0
                    )}
                  {block.node}
                </>
              )}
            </div>
          );
        })}
      </div>
    </MeasurementContainer>
  );

  const measurementCol1 =
    config.columns === 2 ? (
      <MeasurementContainer widthPx={colWidthPx(ratio1)}>
        <div
          className={`${spaceClass} ${justifyClass ?? ""}`}
          style={{ paddingLeft: gutterX, paddingRight: outerPadX }}
        >
          {col1Blocks.map((block, i) => {
            const isNewSection =
              i === 0 || col1Blocks[i - 1].sectionKey !== block.sectionKey;
            return (
              <div
                key={i}
                ref={col1.setRef(i)}
                className={blockGapClass(col1Blocks, i)}
              >
                {config.sectionDivider && isNewSection && i !== 0 && (
                  <hr className="mb-4" />
                )}
                {isNewSection &&
                  sectionHeadingNode(
                    instanceFor(block.sectionKey, col1Instances),
                    1
                  )}
                {block.node}
              </div>
            );
          })}
        </div>
      </MeasurementContainer>
    ) : null;

  const pageCount =
    config.columns === 2
      ? Math.max(col0.pageGroups.length, col1.pageGroups.length)
      : col0.pageGroups.length;

  // Nearly-empty last page → suggest a smaller Size / Fit to one page. Only
  // columns that actually reach the last page count toward its fill.
  const lastPageFill =
    Math.max(
      ...[col0, col1]
        .filter((c) => c.pageGroups.length === pageCount)
        .map((c) => c.lastPageHeight)
    ) / columnPageContentHeight;
  const pageFillHint = edit.editable &&
    !fitToPage &&
    pageCount > 1 &&
    col0.measured &&
    col1.measured &&
    lastPageFill < 0.25 && (
      <PageFillHint pageNumber={pageCount} fill={lastPageFill} />
    );

  const pages = Array.from({ length: pageCount }, (_, pageIndex) => {
    const group0 = col0.pageGroups[pageIndex] ?? [];
    const prevGroup0 = col0.pageGroups[pageIndex - 1] ?? [];
    const prevSection0 =
      pageIndex === 0
        ? ""
        : (col0Blocks[prevGroup0[prevGroup0.length - 1]]?.sectionKey ?? "");

    if (config.columns === 1) {
      return (
        <ResumePage
          key={pageIndex}
          widthPx={widthPx}
          heightPx={heightPx}
          pageIndex={pageIndex}
          pageCount={pageCount}
          background={background}
          colors={colorsTuple}
          footer={pageIndex === pageCount - 1 && pageFillHint}
        >
          <div
            className={`${spaceClass} ${justifyClass ?? ""}`}
            style={{
              padding: marginPx,
              height: "100%",
              boxSizing: "border-box",
              zoom: fitScale,
            }}
          >
            {pageIndex === 0 && headerNode}
            {renderColumnBlocks(
              col0Blocks,
              col0Instances,
              group0,
              prevSection0,
              0
            )}
          </div>
        </ResumePage>
      );
    }

    const group1 = col1.pageGroups[pageIndex] ?? [];
    const prevGroup1 = col1.pageGroups[pageIndex - 1] ?? [];
    const prevSection1 =
      pageIndex === 0
        ? ""
        : (col1Blocks[prevGroup1[prevGroup1.length - 1]]?.sectionKey ?? "");

    // `sidebarSide: "right"` swaps which physical side (not which logical
    // column — col0 stays the sidebar's content, col1 stays the main
    // column's) the sidebar renders on; `headerSpan: "main"` renders the
    // header inside the main column instead of full page width, so a
    // `sidebarFill: "solid"` sidebar (tech-sidebar) can run full page height
    // uninterrupted by it. Note: `headerHeight` below is still measured at
    // full page width (see `headerMeasurement`) even when the header
    // actually renders inside the narrower main column for `headerSpan:
    // "main"`. That under-reserves: the narrower column wraps the header
    // taller than measured, so page 0's main column can overflow slightly.
    const sidebarRight = config.sidebarSide === "right";
    // Page 0 under a full-width header: the header wrapper already supplies
    // the top margin, so the columns start flush.
    const colPadTop =
      pageIndex === 0 && config.headerSpan !== "main" ? 0 : marginPx;
    const headerSpansMain = config.headerSpan === "main";
    const sidebarFillColor =
      config.sidebarFill === "solid"
        ? primaryColor
        : config.sidebarFill === "tint"
          ? secondaryColor + "10"
          : undefined;
    const sidebarTextColor =
      config.sidebarFill === "solid" ? theme.backgroundColor : undefined;

    const sidebarDiv = (
      <div
        key="sidebar"
        className={justifyClass}
        style={{
          width: `${ratio0 * 100}%`,
          paddingTop: colPadTop,
          paddingBottom: marginPx,
          paddingLeft: sidebarRight ? gutterX : outerPadX,
          paddingRight: sidebarRight ? outerPadX : gutterX,
          backgroundColor: sidebarFillColor,
          color: sidebarTextColor,
          overflowY: "hidden",
          zoom: fitScale,
        }}
      >
        {renderColumnBlocks(col0Blocks, col0Instances, group0, prevSection0, 0)}
      </div>
    );

    const mainDiv = (
      <div
        key="main"
        className={justifyClass}
        style={{
          width: `${ratio1 * 100}%`,
          paddingTop: colPadTop,
          paddingBottom: marginPx,
          paddingLeft: sidebarRight ? outerPadX : gutterX,
          paddingRight: sidebarRight ? gutterX : outerPadX,
          overflowY: "hidden",
          zoom: fitScale,
        }}
      >
        {headerSpansMain && pageIndex === 0 && headerNode}
        {renderColumnBlocks(col1Blocks, col1Instances, group1, prevSection1, 1)}
      </div>
    );

    return (
      <ResumePage
        key={pageIndex}
        widthPx={widthPx}
        heightPx={heightPx}
        pageIndex={pageIndex}
        pageCount={pageCount}
        background={background}
        colors={colorsTuple}
        footer={pageIndex === pageCount - 1 && pageFillHint}
      >
        {!headerSpansMain && pageIndex === 0 && (
          // Zoomed with the columns so "fit to one page" shrinks the whole page.
          <div
            className={spaceClass}
            style={{ padding: marginPx, paddingBottom: 0, zoom: fitScale }}
          >
            {headerNode}
          </div>
        )}
        <div
          className={`flex ${spaceClass}`}
          style={{
            height:
              !headerSpansMain && pageIndex === 0
                ? `calc(100% - ${(headerHeight + marginPx) * fitScale}px)`
                : "100%",
          }}
        >
          {sidebarRight ? [mainDiv, sidebarDiv] : [sidebarDiv, mainDiv]}
        </div>
      </ResumePage>
    );
  });

  const body = (
    <div
      style={{
        fontFamily,
        color: theme.textColor,
        backgroundColor: theme.backgroundColor,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
      }}
    >
      {headerMeasurement}
      {measurement}
      {measurementCol1}
      {pages}
    </div>
  );

  if (!edit.editable) return body;

  return (
    <DndContext
      id="template-engine"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleItemDragEnd}
    >
      <SortableContext
        items={sortableIds}
        strategy={verticalListSortingStrategy}
      >
        {body}
      </SortableContext>
    </DndContext>
  );
};
