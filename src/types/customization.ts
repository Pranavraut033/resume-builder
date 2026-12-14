import { Customization } from "@prisma/client";

import { BackgroundId, VALID_BACKGROUND_IDS } from "@/lib/backgrounds/types";
import { DateFormat, VALID_DATE_FORMATS } from "@/lib/date";
import { ALL_FONT_NAMES, LEGACY_FONT_MAP } from "@/lib/fonts/registry";

export type { DateFormat } from "@/lib/date";

/**
 * Adapted from Resumify (https://github.com/Afif718/Resumify)
 * Copyright (c) 2025 M. H. A. Afif
 * Licensed under MIT License
 */
export type TemplateType =
  | "tech-sidebar"
  | "business-professional"
  | "modern-minimal"
  | "elegant-timeline"
  | "creative-modern"
  | "bjet-professional"
  | "compact-modern"
  | "two-tone"
  | "academic-serif"
  | "european-modern"
  | "europass-classic"
  | "executive-classic"
  | "swiss-grid"
  | "bold-band"
  | "split-column"
  | "accent-modern"
  | "portfolio"
  | "lebenslauf"
  | "infographic";

/**
 * Cover-letter templates, independent of `TemplateType` (the resume's
 * template). One per distinct letterhead; the ids are shared with the resume
 * template each letterhead first belonged to, so stored rows keep working.
 */
export type CoverLetterTemplateType =
  | "business-professional"
  | "compact-modern"
  | "tech-sidebar"
  | "creative-modern";

/** Abstract picker groups — deliberately not profession names. */
export type TemplateCategory =
  | "classic"
  | "compact"
  | "structured"
  | "modern"
  | "expressive";

/** Picker order, labels and one-liners. */
export const TEMPLATE_CATEGORIES: Array<{
  id: TemplateCategory;
  label: string;
  blurb: string;
}> = [
  {
    id: "classic",
    label: "Classic",
    blurb: "Traditional, serif-leaning, safe with recruiters",
  },
  {
    id: "compact",
    label: "Compact",
    blurb: "The most content per page, ATS-first",
  },
  {
    id: "structured",
    label: "Structured",
    blurb: "Grids, gutters, labelled rows",
  },
  {
    id: "modern",
    label: "Modern",
    blurb: "Clean contemporary two-column layouts",
  },
  {
    id: "expressive",
    label: "Expressive",
    blurb: "Colour, bands, visual emphasis",
  },
];

export type PageFormat = "letter" | "a4";
export type FontSize = "small" | "medium" | "large";
export type MarginSize = "narrow" | "normal" | "wide";
export type Leading = "small" | "medium" | "large";

export type ThemeColors = [
  primaryColor: string,
  secondaryColor: string,
  accentColor: string,
  textColor: string,
  backgroundColor: string,
];

export const DEFAULT_COLORS: ThemeColors = [
  "#1d4ed8",
  "#475569",
  "#6d28d9",
  "#1f2937",
  "#ffffff",
];
type PartiallyOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type SanitizedCustomization = PartiallyOptional<
  Customization,
  "id" | "createdAt" | "updatedAt"
>;

export const DEFAULT_CUSTOMIZATION: SanitizedCustomization = {
  template: "modern-minimal",
  pageFormat: "a4",
  fontSize: "medium",
  fontFamily: "Inter",
  lineHeight: "medium",
  colors: DEFAULT_COLORS.join(","),
  marginSize: "normal",
  background: "none",
  dateFormat: "locale",
  themeJson: null,
  fitToPage: false,
  coverLetterTemplate: null,
};

export type Template = {
  id: TemplateType;
  name: string;
  description: string;
  fontFamily: string;
  features: string[];
  bestFor: string;
  colors?: ThemeColors;
  /** Page background pattern applied when this template is selected. */
  background?: BackgroundId;
  category: TemplateCategory;
};

export const AVAILABLE_TEMPLATES: Array<Template> = [
  {
    id: "modern-minimal",
    category: "modern",
    name: "Modern Minimal",
    description:
      "Borderless two-column layout with skill chips and pill-style date badges",
    fontFamily: "Poppins",
    features: ["Two-column layout", "Skill chips", "Pill date badges"],
    bestFor: "Creative professionals, designers, modern companies",
    colors: ["#1d4ed8", "#475569", "#6d28d9", "#1f2937", "#ffffff"],
  },
  {
    id: "tech-sidebar",
    category: "modern",
    name: "Tech Sidebar",
    description:
      "Full-height dark sidebar rail with a plain bullet skills list",
    fontFamily: "Inter",
    features: [
      "Full-height dark sidebar",
      "Uppercase headings",
      "Plain skills list",
    ],
    bestFor: "Software developers, engineers, technical roles",
    colors: ["#0ea5e9", "#64748b", "#22d3ee", "#0f172a", "#ffffff"],
  },
  {
    id: "creative-modern",
    category: "expressive",
    name: "Creative Modern",
    description:
      "Diagonal gradient header over a right-hand accent sidebar with dot-marker entries",
    fontFamily: "Montserrat",
    features: ["Gradient header", "Right sidebar", "Skill chips"],
    bestFor: "Creative roles, startups, design-focused companies",
    colors: ["#7c3aed", "#64748b", "#ec4899", "#1f2937", "#ffffff"],
  },
  {
    id: "two-tone",
    category: "expressive",
    name: "Two-Tone",
    description: "Split colour-block header with a tinted two-column body",
    fontFamily: "Poppins",
    features: ["Split colour-block header", "Tinted sidebar", "Skill chips"],
    bestFor: "Marketing, sales, and design-forward roles",
    colors: ["#0f766e", "#57534e", "#f59e0b", "#1c1917", "#ffffff"],
  },
  {
    id: "business-professional",
    category: "classic",
    name: "Ivy Classic",
    description:
      "Harvard/Ivy-League career-office format: serif type, name over a full rule, centered capital section titles, dates flush right and a run-in Skills & Interests block.",
    fontFamily: "Gelasio",
    features: [
      "Serif typography",
      "Centered section titles",
      "Run-in skill lines",
    ],
    bestFor:
      "Finance, law, consulting, graduate programs and other traditional applications",
    colors: ["#334155", "#64748b", "#334155", "#1e293b", "#ffffff"],
  },
  {
    id: "academic-serif",
    category: "classic",
    name: "Academic",
    description:
      "Academic CV with small-caps serif headings and a year column down the left, so long lists of positions, talks and papers stay easy to scan.",
    fontFamily: "Merriweather",
    features: ["Year column", "Small-caps serif headings", "Justified text"],
    bestFor:
      "Researchers, academics, PhD and postdoc applications, teaching roles",
    colors: ["#7c2d12", "#57534e", "#7c2d12", "#292524", "#ffffff"],
  },
  {
    id: "elegant-timeline",
    category: "classic",
    name: "Elegant Timeline",
    description:
      "Fully centered layout with a light-weight name and a connecting timeline rail",
    fontFamily: "Lora",
    features: ["Centered layout", "Timeline rail", "Light-weight name"],
    bestFor: "Experienced professionals, career changers",
    colors: ["#831843", "#78716c", "#831843", "#292524", "#ffffff"],
  },
  {
    id: "bjet-professional",
    category: "structured",
    name: "BJet Professional",
    description:
      "Bordered table CV with a boxed header: each entry is a compact one-row head (role, company, dates) over its bullets.",
    fontFamily: "Playfair Display",
    features: ["Bordered entry tables", "Boxed header", "Structured CV format"],
    bestFor: "Senior positions, executive roles, premium applications",
    colors: ["#1e3a5f", "#4b5563", "#1e3a5f", "#111827", "#ffffff"],
  },
  {
    id: "compact-modern",
    category: "compact",
    name: "ATS Compact",
    description:
      "Jake's-Resume style single column: centered name, small-caps ruled headings, one-line entries and 'Category: skills' rows. The densest layout.",
    fontFamily: "Inter",
    features: [
      "One-line entries",
      "Small-caps ruled headings",
      "Category skill rows",
    ],
    bestFor:
      "Applying through job portals, engineering and analyst roles, anyone fitting a lot onto one page",
    colors: ["#1f2937", "#4b5563", "#1f2937", "#111827", "#ffffff"],
  },
  {
    id: "european-modern",
    category: "modern",
    name: "European Modern",
    description:
      "Light-tint sidebar with a circular photo and summary up top, a small overline headline above a light-weight name, and a dotted date-rail for experience and education entries",
    fontFamily: "Inter",
    features: [
      "Overline headline over light-weight name",
      "Tinted sidebar with photo & summary",
      "Dotted date-rail entries",
    ],
    bestFor:
      "European-format CVs, candidates who want a photo with a soft, modern look",
    colors: ["#1855a0", "#66717b", "#3f6d9c", "#30353a", "#ffffff"],
    background: "corner-dots",
  },
  {
    id: "europass-classic",
    category: "structured",
    name: "Europass Classic",
    description:
      "Europass-style CV with dates in a grey label column beside each entry, small-caps section titles and a category skill table.",
    fontFamily: "Arial",
    features: [
      "Official Europass-style layout",
      "Label/value column entries",
      "Small-caps section headings",
    ],
    bestFor:
      "EU institution and government applications, roles expecting the standard Europass format",
    colors: ["#111111", "#555555", "#111111", "#111111", "#ffffff"],
  },
  {
    id: "executive-classic",
    category: "classic",
    name: "Executive Classic",
    description:
      "Leadership resume with an accent-bar header, bold bar section titles and a three-across core-competencies grid.",
    fontFamily: "Libre Baskerville",
    features: [
      "Accent-bar header",
      "Core-competencies grid",
      "Bold bar headings",
    ],
    bestFor:
      "Directors, executives and senior leaders with a long track record",
    colors: ["#1e3a5f", "#4b5563", "#7c5e2f", "#111827", "#ffffff"],
  },
  {
    id: "swiss-grid",
    category: "structured",
    name: "Swiss Grid",
    description:
      "International Typographic style: section labels in a left grid column, hairline rules, a light oversized name and one red accent.",
    fontFamily: "Work Sans",
    features: ["Label gutter grid", "Hairline rules", "Light display name"],
    bestFor: "Design-minded applicants who want a precise, grid-built page",
    colors: ["#111111", "#525252", "#e11d48", "#171717", "#ffffff"],
  },
  {
    id: "bold-band",
    category: "expressive",
    name: "Bold Band",
    description:
      "Single column with a full-width colour band header, accent-marker entries, skill chips and date badges",
    fontFamily: "Montserrat",
    features: [
      "Colour-band header",
      "Accent-marker entries",
      "Skill chips",
      "Date badges",
    ],
    bestFor: "Marketing, sales, startups, early-career applicants",
    colors: ["#0f766e", "#475569", "#b45309", "#1f2937", "#ffffff"],
  },
  {
    id: "split-column",
    category: "compact",
    name: "Split Column",
    description:
      "Deedy-style asymmetric two columns: a thin oversized name, a narrow column for education and skills, and a wide one for dense one-line experience.",
    fontFamily: "Source Sans Pro",
    features: [
      "Asymmetric two columns",
      "Thin display name",
      "One-line entries",
    ],
    bestFor:
      "Students and early-career engineers fitting projects and skills onto one page",
    colors: ["#374151", "#6b7280", "#2563eb", "#1f2937", "#ffffff"],
  },
  {
    id: "accent-modern",
    category: "compact",
    name: "Accent",
    description:
      "Awesome-CV inspired: a light centered name, section titles whose first letters carry the accent colour, and a clean skill table.",
    fontFamily: "Roboto",
    features: ["Accent-lead headings", "Light centered name", "Skill table"],
    bestFor: "Tech, product and design roles that want polish without columns",
    colors: ["#333333", "#5d5d5d", "#dc3522", "#333333", "#ffffff"],
  },
  {
    id: "portfolio",
    category: "expressive",
    name: "Portfolio",
    description:
      "Credits-list layout: projects and other work as compact year | title | venue rows, two to a line when short, under a split header.",
    fontFamily: "IBM Plex Sans",
    features: ["Credits-list entries", "Split header", "Run-in skills"],
    bestFor:
      "Anyone whose work is a list of projects, clients, shows or publications",
    colors: ["#111827", "#6b7280", "#0d9488", "#111827", "#ffffff"],
  },
  {
    id: "lebenslauf",
    category: "structured",
    name: "Lebenslauf",
    description:
      "German tabular CV: a personal-details table beside a portrait photo, then dates in a left column against each entry.",
    fontFamily: "Open Sans",
    features: ["Personal-details table", "Portrait photo", "Date column"],
    bestFor:
      "Applications in Germany, Austria and Switzerland, and other roles expecting a photo",
    colors: ["#1f3a5f", "#5b6670", "#1f3a5f", "#22272e", "#ffffff"],
  },
  {
    id: "infographic",
    category: "expressive",
    name: "Infographic",
    description:
      "Visual layout with a solid right sidebar, a colour band header, a timeline rail and language-level dots. The text stays real and readable.",
    fontFamily: "Poppins",
    features: ["Solid right sidebar", "Timeline rail", "Language dots"],
    bestFor: "Networking, direct outreach and creative or client-facing roles",
    colors: ["#1e3a8a", "#64748b", "#f59e0b", "#1f2937", "#ffffff"],
  },
];

export const AVAILABLE_COVER_LETTER_TEMPLATES: Array<{
  id: CoverLetterTemplateType;
  name: string;
}> = [
  { id: "business-professional", name: "Classic" },
  { id: "compact-modern", name: "Compact" },
  { id: "tech-sidebar", name: "Sidebar" },
  { id: "creative-modern", name: "Accent" },
];

export const VALID_COVER_LETTER_TEMPLATE_IDS = new Set(
  AVAILABLE_COVER_LETTER_TEMPLATES.map((t) => t.id)
);

/** Retired resume template ids → the template that replaced them. */
export const LEGACY_TEMPLATE_ALIASES: Record<string, TemplateType> = {
  "ats-clean": "compact-modern",
  "euro-sidebar": "tech-sidebar",
  "french-elegant": "european-modern",
};

/** Retired cover-letter ids → the letterhead that absorbed them. */
export const LEGACY_COVER_LETTER_ALIASES: Record<
  string,
  CoverLetterTemplateType
> = {
  "academic-serif": "business-professional",
  "elegant-timeline": "business-professional",
  "modern-minimal": "compact-modern",
  "bjet-professional": "compact-modern",
  "two-tone": "creative-modern",
  "euro-sidebar": "tech-sidebar",
};

/** Cover letter used when `coverLetterTemplate` is null. */
export const CATEGORY_COVER_LETTER: Record<
  TemplateCategory,
  CoverLetterTemplateType
> = {
  classic: "business-professional",
  compact: "compact-modern",
  structured: "compact-modern",
  modern: "compact-modern",
  expressive: "creative-modern",
};

const VALID_TEMPLATE_IDS = new Set<string>(
  AVAILABLE_TEMPLATES.map((template) => template.id)
);

/** Any stored id → a live template id. Unknown ids fall back to the default. */
export function resolveTemplateId(id: string | null | undefined): TemplateType {
  const aliased = (id && LEGACY_TEMPLATE_ALIASES[id]) || id;
  return aliased && VALID_TEMPLATE_IDS.has(aliased)
    ? (aliased as TemplateType)
    : (DEFAULT_CUSTOMIZATION.template as TemplateType);
}

/** A stored cover-letter id → a live one, or null when unset/unknown. */
export function resolveCoverLetterId(
  id: string | null | undefined
): CoverLetterTemplateType | null {
  if (!id) return null;
  const aliased = LEGACY_COVER_LETTER_ALIASES[id] ?? id;
  return VALID_COVER_LETTER_TEMPLATE_IDS.has(aliased as CoverLetterTemplateType)
    ? (aliased as CoverLetterTemplateType)
    : null;
}

export function templateCategory(id: string | null | undefined) {
  const resolved = resolveTemplateId(id);
  return AVAILABLE_TEMPLATES.find((t) => t.id === resolved)!.category;
}

/** The cover letter that renders: the explicit pick, else the resume
 * template's category default (tech-sidebar keeps its own sidebar letter). */
export function resolveCoverLetterTemplate({
  template,
  coverLetterTemplate,
}: Pick<
  SanitizedCustomization,
  "template" | "coverLetterTemplate"
>): CoverLetterTemplateType {
  const explicit = resolveCoverLetterId(coverLetterTemplate);
  if (explicit) return explicit;
  const resumeId = resolveTemplateId(template);
  return resumeId === "tech-sidebar"
    ? "tech-sidebar"
    : CATEGORY_COVER_LETTER[templateCategory(resumeId)];
}

export const AVAILABLE_FONTS = ALL_FONT_NAMES;

// Legacy names stay valid so old rows still load (mapped at render time).
export const VALID_FONT_FAMILIES = new Set([
  ...AVAILABLE_FONTS,
  ...Object.keys(LEGACY_FONT_MAP),
]);
export const VALID_PAGE_FORMATS: PageFormat[] = ["letter", "a4"];
export const VALID_FONT_SIZES: FontSize[] = ["small", "medium", "large"];
export const VALID_MARGIN_SIZES: MarginSize[] = ["narrow", "normal", "wide"];
export const VALID_LETTER_SPACINGS: Leading[] = ["small", "medium", "large"];

const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function validateColors(colors: ThemeColors) {
  if (colors.length !== 5) {
    throw new Error(
      `Invalid number of color values provided. Expected 5 but got ${colors.length}.`
    );
  }

  const hasInvalid = colors.some((color) => !HEX_COLOR_REGEX.test(color));

  if (hasInvalid) {
    throw new Error(
      "Invalid color format detected. Colors must be in hex format (e.g., #RRGGBB)."
    );
  }
}

/**
 * Throws on an invalid value. Retired template / cover-letter ids are
 * rewritten in place to their replacement rather than rejected, so rows saved
 * before a merge keep saving.
 */
export function validateCustomization(c: SanitizedCustomization) {
  if (c.template && LEGACY_TEMPLATE_ALIASES[c.template]) {
    c.template = LEGACY_TEMPLATE_ALIASES[c.template];
  }
  if (c.coverLetterTemplate) {
    c.coverLetterTemplate =
      LEGACY_COVER_LETTER_ALIASES[c.coverLetterTemplate] ??
      c.coverLetterTemplate;
  }
  const {
    template,
    fontSize,
    pageFormat,
    fontFamily,
    colors,
    marginSize,
    lineHeight,
    background,
    dateFormat,
    themeJson,
    fitToPage,
    coverLetterTemplate,
  } = c;

  if (template && !VALID_TEMPLATE_IDS.has(template)) {
    throw new Error("Invalid template selected.");
  }

  if (
    coverLetterTemplate &&
    !VALID_COVER_LETTER_TEMPLATE_IDS.has(
      coverLetterTemplate as CoverLetterTemplateType
    )
  ) {
    throw new Error("Invalid cover letter template selected.");
  }

  if (fontSize && !VALID_FONT_SIZES.includes(fontSize as FontSize)) {
    throw new Error("Invalid font size selected.");
  }

  if (pageFormat && !VALID_PAGE_FORMATS.includes(pageFormat as PageFormat)) {
    throw new Error("Invalid page format selected.");
  }

  if (fontFamily && !VALID_FONT_FAMILIES.has(fontFamily)) {
    throw new Error("Invalid font family selected.");
  }

  if (marginSize && !VALID_MARGIN_SIZES.includes(marginSize as MarginSize)) {
    throw new Error("Invalid margin size selected.");
  }

  if (lineHeight && !VALID_LETTER_SPACINGS.includes(lineHeight as Leading)) {
    throw new Error("Invalid line height selected.");
  }

  if (colors) {
    const colorsSplit = colors.split(",");
    void validateColors(colorsSplit as ThemeColors);
  }

  if (background && !VALID_BACKGROUND_IDS.has(background as BackgroundId)) {
    throw new Error("Invalid background selected.");
  }

  if (dateFormat && !VALID_DATE_FORMATS.includes(dateFormat as DateFormat)) {
    throw new Error("Invalid date format selected.");
  }

  if (fitToPage !== undefined && typeof fitToPage !== "boolean") {
    throw new Error("Invalid fitToPage value.");
  }

  if (themeJson) {
    let theme: ThemeConfig;
    try {
      theme = JSON.parse(themeJson);
    } catch {
      throw new Error("Invalid themeJson: not valid JSON.");
    }
    validateThemeConfig(theme);
  }
}

export const COLOR_PRESETS: Array<{
  name: string;
  hex: string;
  colors: ThemeColors;
}> = [
  {
    name: "Blue",
    hex: "#2563eb",
    colors: ["#1d4ed8", "#475569", "#6d28d9", "#1f2937", "#ffffff"],
  },
  {
    name: "Navy",
    hex: "#1e3a8a",
    colors: ["#1e40af", "#1e3a8a", "#3730a3", "#1f2937", "#ffffff"],
  },
  {
    name: "Green",
    hex: "#15803d",
    colors: ["#15803d", "#166534", "#065f46", "#1f2937", "#ffffff"],
  },
  {
    name: "Purple",
    hex: "#7c3aed",
    colors: ["#7c3aed", "#5b21b6", "#4c1d95", "#1f2937", "#ffffff"],
  },
  {
    name: "Rose",
    hex: "#be123c",
    colors: ["#be123c", "#9f1239", "#881337", "#1f2937", "#ffffff"],
  },
  {
    name: "Teal",
    hex: "#0f766e",
    colors: ["#0f766e", "#134e4a", "#115e59", "#1f2937", "#ffffff"],
  },
  {
    name: "Orange",
    hex: "#c2410c",
    colors: ["#c2410c", "#9a3412", "#7c2d12", "#1f2937", "#ffffff"],
  },
  {
    name: "Charcoal",
    hex: "#374151",
    colors: ["#374151", "#4b5563", "#6b7280", "#1f2937", "#ffffff"],
  },
  {
    name: "Crimson",
    hex: "#dc2626",
    colors: ["#dc2626", "#991b1b", "#7f1d1d", "#1f2937", "#ffffff"],
  },
  {
    name: "Amber",
    hex: "#d97706",
    colors: ["#d97706", "#b45309", "#92400e", "#1f2937", "#ffffff"],
  },
  {
    name: "Emerald",
    hex: "#059669",
    colors: ["#059669", "#047857", "#065f46", "#1f2937", "#ffffff"],
  },
  {
    name: "Cyan",
    hex: "#0891b2",
    colors: ["#0891b2", "#0e7490", "#155e75", "#1f2937", "#ffffff"],
  },
  {
    name: "Indigo",
    hex: "#4f46e5",
    colors: ["#4f46e5", "#4338ca", "#3730a3", "#1f2937", "#ffffff"],
  },
  {
    name: "Fuchsia",
    hex: "#c026d3",
    colors: ["#c026d3", "#a21caf", "#86198f", "#1f2937", "#ffffff"],
  },
  {
    name: "Slate",
    hex: "#475569",
    colors: ["#475569", "#334155", "#1e293b", "#1f2937", "#ffffff"],
  },
  {
    name: "Brown",
    hex: "#78350f",
    colors: ["#78350f", "#5c2a0c", "#451a03", "#1f2937", "#ffffff"],
  },
];

// ── Theme engine ──────────────────────────────────────────────────────────
// Presentation (fonts/spacing/per-section overrides) lives here, persisted
// as Customization.themeJson. Structure (section order/hidden/custom) lives
// on Resume.contentJson.sectionLayout — see src/types/resume.ts.
//
// themeJson is null for every pre-engine row; legacyToTheme() (see
// src/lib/theme/legacyToTheme.ts) derives an equivalent ThemeConfig from the
// legacy scalar columns (fontSize/colors/marginSize/lineHeight/fontFamily)
// so old rows render identically until the user edits and it gets persisted.

export type HeadingStyle =
  | "uppercase"
  | "underline"
  | "bar"
  | "serif"
  | "plain"
  | "accent-rule"
  | "rule-above"
  | "boxed"
  // Awesome-CV style: first 3 characters in the accent colour, then a thin
  // full-width rule on the same row.
  | "accent-lead"
  // Swiss style: label in a left 22% gutter, content beside it. Template-level
  // only (single column); never a valid per-section override.
  | "gutter";

/** Header block layout — how name/headline/contacts are arranged. */
export type HeaderStyle =
  | "underline"
  | "centered"
  | "band"
  | "left-accent"
  | "minimal"
  | "plain"
  | "gradient"
  | "boxed"
  | "split"
  | "overline"
  // Left stack (name/headline/contacts) with the photo top-right; no rule/fill.
  | "photo-right";

/** How dated entries (experience/education/projects/volunteer) render. */
export type EntryStyle =
  | "standard"
  | "timeline"
  | "compact"
  | "marker"
  | "table"
  | "date-column"
  | "label-column"
  // Portfolio credits list: `Year │ Title — venue` one row per item.
  | "credits";

/** How the languages section renders proficiency. */
export type LanguageStyle = "text" | "dots";

/** Profile photo corner treatment. */
export type PhotoShape = "circle" | "squircle" | "square";

/** Profile photo border/elevation treatment. */
export type PhotoFrame = "none" | "ring" | "shadow";

/** How the skills section renders: flat text, tag chips, a labeled list, a
 * bordered label/value row (bjet-professional), a 2-column accent-ruled
 * grid, or borderless label/value columns (the light-weight cousin of `table`). */
export type SkillStyle =
  | "inline"
  | "chips"
  | "list"
  | "table"
  | "grid"
  | "columns";

/** Whether dated-entry date ranges render as plain text or a tinted pill badge. */
export type DateStyle = "plain" | "badge";

/** Glyph used for achievement/custom-section bullet points. */
export type BulletStyle = "disc" | "dot" | "dash";

export type PerSectionOverride = Partial<{
  color: string;
  headingStyle: HeadingStyle;
  gap: Leading;
  hidden: boolean;
}>;

export type ThemeConfig = {
  colors: ThemeColors;
  fonts: {
    family: string;
    baseSize: FontSize;
    lineHeight: Leading;
    headingSize: FontSize;
    nameSize: FontSize;
  };
  spacing: {
    margin: MarginSize;
    sectionGap: Leading;
    itemGap: Leading;
  };
  /** Keyed by section id (built-in or custom-section uuid). */
  perSection?: Record<string, PerSectionOverride>;
};

export function defaultThemeFromScalars(
  customization: SanitizedCustomization
): ThemeConfig {
  return {
    colors: customization.colors.split(",") as ThemeColors,
    fonts: {
      family: customization.fontFamily,
      baseSize: customization.fontSize as FontSize,
      lineHeight: customization.lineHeight as Leading,
      headingSize: customization.fontSize as FontSize,
      nameSize: customization.fontSize as FontSize,
    },
    spacing: {
      margin: customization.marginSize as MarginSize,
      sectionGap: "medium",
      itemGap: "medium",
    },
  };
}

function validateThemeConfig(theme: ThemeConfig) {
  validateColors(theme.colors);
  if (!VALID_FONT_FAMILIES.has(theme.fonts.family)) {
    throw new Error("Invalid theme font family.");
  }
  if (!VALID_FONT_SIZES.includes(theme.fonts.baseSize)) {
    throw new Error("Invalid theme base font size.");
  }
  if (!VALID_MARGIN_SIZES.includes(theme.spacing.margin)) {
    throw new Error("Invalid theme margin size.");
  }
  for (const override of Object.values(theme.perSection ?? {})) {
    if (override?.headingStyle === "gutter") {
      throw new Error("Invalid theme heading style: gutter is template-only.");
    }
  }
}

// ── V2 Inline Editor extensions ──────────────────────────────────────────────
// Deprecated: order/hidden moved to Resume.contentJson.sectionLayout (see
// src/types/resume.ts BUILTIN_SECTION_IDS / SectionLayoutSchema), which
// covers all 11 sections instead of this set's 7 and actually persists.
// V2Customization is kept only as an alias for the theme-extended shape.
export type V2Customization = SanitizedCustomization & { themeJson?: string };
