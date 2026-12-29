# Rendering — templates, the three engines, pagination, export

Read this for: adding/fixing a resume template, anything under `src/components/job-v2/engine/` or
`src/lib/pdf/`, PDF/TXT export, pagination, page background/theme resolution.

**To actually add or polish a template, invoke the `resume-template-builder` skill** — it carries the
procedure (axis selection, the gate, visual verification, what to report). This file is the map it reads first.

## Core idea

**Templates are config, not components.** Section content (order, visibility, custom sections) is resolved
once by `buildSections()` and rendered by **three engines from the same `TemplateConfig` + section registry**,
so DOM, PDF, and TXT stay in sync by construction. Adding a template should mean adding a config object — if
you find yourself writing a new component per template, stop and check whether an existing style axis
expresses it.

## The 19 templates

`TEMPLATE_CONFIG` in `src/components/job-v2/engine/templates.ts` is a
`Partial<Record<TemplateType, TemplateConfig>>`. Each `AVAILABLE_TEMPLATES` entry carries a `category`
(`TEMPLATE_CATEGORIES`, abstract names on purpose — never profession names), which groups the picker and picks
the default cover letter:

| Category   | Templates                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------- |
| Classic    | `business-professional` (Ivy Classic) · `executive-classic` · `academic-serif` · `elegant-timeline` |
| Compact    | `compact-modern` (ATS Compact) · `split-column` · `accent-modern`                                   |
| Structured | `swiss-grid` · `europass-classic` · `bjet-professional` · `lebenslauf`                              |
| Modern     | `modern-minimal` · `tech-sidebar` · `european-modern`                                               |
| Expressive | `creative-modern` · `bold-band` · `two-tone` · `portfolio` · `infographic`                          |

Retired ids `ats-clean`, `euro-sidebar`, `french-elegant` are not in `TemplateType`; they still load through
`resolveTemplateId()` / `LEGACY_TEMPLATE_ALIASES` (→ `compact-modern`, `tech-sidebar`, `european-modern`).

`resolveTemplateConfig()` applies defaults once so every engine sees the same fully-resolved config.

### Style axes

`columns` and `heading` are the only **required** axes. Everything else is optional with a default in
`CONFIG_DEFAULTS` (`templates.ts`): `header`, `entryStyle`, `photoShape`, `photoFrame`, `skillStyle`,
`dateStyle`, `bulletStyle`, `sidebarSide`, `sidebarFill`, `headerSpan`, `justifyText`, `nameWeight`,
`sectionDivider`, `headingAlign`, `languageStyle` (`text` | `dots`) — plus uncounted extras like `columnRatio`, `sectionColumn`,
`headingSmallCaps`, `headingSidebar`.

**Style axis unions** (from `src/types/customization.ts`):

- `HeadingStyle`: `uppercase`, `underline`, `bar`, `serif`, `plain`, `accent-rule`, `rule-above`, `boxed`,
  `accent-lead` (first 3 letters in `accentColor`, the rest in `textColor` — not the heading colour, which often
  equals the accent — then a grey rule), `gutter` (label in a 16%-wide left gutter; label + first block are one
  unit; falls back to `rule-above` in 2-column templates and sidebars; **template-level only** —
  `validateThemeConfig` rejects it as a per-section override)
- `HeaderStyle`: `underline`, `centered`, `band`, `left-accent`, `minimal`, `plain`, `gradient`, `boxed`, `split`,
  `overline`, `photo-right` (Lebenslauf: labelled details table + 4:5 portrait photo top-right). `split` keeps the
  photo in the filled name block — inside the contact block it squeezed emails/URLs into `fitLabel` "…".
- `EntryStyle`: `standard`, `timeline`, `compact`, `marker`, `table`, `date-column`, `label-column`, `credits`
  (`Year │ Title — venue` rows, two-up per `creditsTwoUp()` in `engine/credits.ts`; only projects/volunteer go
  through `entryStyle`, experience/education fall back to `compact`)
- `languageStyle: "dots"` draws 5 dots from `parseLanguageLevel()` (`src/lib/languageLevel.ts`, CEFR or words)
  plus the original text; an unparseable level renders exactly as `text`.

`resolveTemplateConfig()` applies those defaults, so **engines must always read the resolved config**, never a
raw `TemplateConfig`.

**`tests/lib/templateDistinctness.test.tsx` enforces two invariants**: every pair of the 19 templates differs on
**≥3 visible axes**, and all templates expose **identical editable fields**. The second is the one that bites — a new
`entryStyle`/`skillStyle` branch must re-wrap the same `EditableText`/`EditableDateRange` fields as the
`standard` branch, not replace them with plain text, or inline editing silently dies for that template.
"Visible" is enforced by the comparison rules: `photoShape`/`photoFrame`/`bulletStyle` are not counted (they
render nothing without a photo, or a one-glyph change), header `minimal` ≡ `plain`, `dateStyle` counts only for
`standard`/`marker` entries, `headingSidebar` only when both are 2-column. Both tests render every template and
take ~10–30s under full-suite load — their timeouts are raised for that, not because they hang.

## Invariants & silent failure modes

These fail green — no type error, no test failure, just wrong output. Know them before touching this surface.

- **`TEMPLATE_CONFIG` is `Partial<Record<…>>`, so a missing entry is not a type error.** The distinctness test
  derives its id list from `Object.keys(TEMPLATE_CONFIG)`, so it won't notice either. A template registered in
  `TemplateType` + `AVAILABLE_TEMPLATES` but missing from `TEMPLATE_CONFIG` silently renders as
  `modern-minimal` while `type-check` and the whole suite stay green. **An id must land in all three places.**
- **`AVAILABLE_TEMPLATES` (`src/types/customization.ts`) is the source of truth for valid ids** —
  `validateCustomization()` derives `VALID_TEMPLATE_IDS` from it and rejects anything else at the write
  boundary.
- **A `fontFamily` not in `src/lib/pdf/fonts.ts` (`GOOGLE_FONTS`/`SYSTEM_FONT_MAP`) resolves to Helvetica in
  the PDF only** — no error, so the export silently stops matching the preview. (Georgia/Garamond/Verdana/
  Trebuchet MS used to do exactly this; they're now legacy names mapped to embedded fonts — see below.)
- **TXT export is config-blind by design.** `TxtSectionBuilder` receives only `{ resume, instance }` — no
  style axis ever reaches it. TXT changes only when section order/column/visibility changes via
  `buildSections()`. Never widen that signature to make an axis reach TXT.
- **The DOM↔PDF parity test (`tests/lib/pdf/templateParity.test.tsx`) compares text, not geometry.** It renders
  every template through both engines and checks section/entry order, key values and leaked markup — jsdom
  has no layout, so page breaks and heights are NOT covered. An axis implemented in `TemplateEngine.tsx` and
  forgotten in `PDFTemplateEngine.tsx` can still pass it; grep both sides and compare branch counts.
- **`resolveStyles.ts` reads nothing from `TemplateConfig`** and has no axis branches — a new axis never
  belongs there.
- **A PDF `borderColor`/`border{Top,Right,Bottom,Left}Color` fed `withAlpha()`'s `rgba(...)` string renders a
  wildly wrong (often red- or green-dominant) color, not a translucent one** — react-pdf/pdfkit mis-parses it.
  Use `borderTint()` (same file, `src/lib/pdf/resolveStyles.ts`) for any border prop; `withAlpha` stays correct
  for `color`/`backgroundColor` only. This has already recurred once after being fixed for bjet-professional's
  boxed header — the `rule-above`/`boxed` heading styles reintroduced it independently.
- **Cover letters are 4 letterheads, resolved in one place.** `CoverLetterTemplateType` is
  `business-professional` (Classic), `compact-modern` (Compact), `tech-sidebar` (Sidebar), `creative-modern`
  (Accent); the picker names come from `AVAILABLE_COVER_LETTER_TEMPLATES`, never from resume names.
  `resolveCoverLetterTemplate(customization)` (`src/types/customization.ts`) is the only resolver — used by
  both `CoverLetterRenderer.tsx` and `pdfExport.ts`; never add a second per-id chain. Order: explicit
  `coverLetterTemplate` (retired ids mapped by `LEGACY_COVER_LETTER_ALIASES`), else the resume template's
  category via `CATEGORY_COVER_LETTER` (`tech-sidebar` keeps the Sidebar letter). A new resume template needs
  only its `category`; it never needs a cover-letter entry. Retired resume ids map via `resolveTemplateId()`
  (`LEGACY_TEMPLATE_ALIASES`), and `validateCustomization()` rewrites both kinds of alias in place instead of
  throwing.
- **Cover letter date formatting is centralized in `src/lib/coverLetterDate.ts`** (`formatCoverLetterDate()`)
  — shared by all four DOM letterheads, all four PDF letterheads, and TXT export (`resumeToText.ts`). Under the
  default `"locale"` `Customization.dateFormat`, it picks DE (`13.08.2026`) vs US (`August 13, 2026`) format
  using the same DE/EU region signal as `regionGuidance.ts`'s `isGermanEuJob()`. Don't reintroduce a
  per-template `new Date().toLocaleDateString(...)` — that's the duplication this file replaced.
- **`BackgroundPdf`'s full-bleed layer is positioned `top:0, left:0` with no offset prop**, because react-pdf
  positions an absolutely-positioned child against the `<Page>`'s border box, not a padding-inset content box
  — a page with `padding` still gets full-bleed coverage with no adjustment. A `-marginPt` "offset" to cancel
  padding (the previous approach) actually pushes the pattern off-page; don't reintroduce it.
- **A "solid" sidebar fill (`sidebarFill: "solid"`, e.g. tech-sidebar, infographic — honours `sidebarSide: "right"`) is painted by a separate
  `fixed`, absolutely-positioned, full-page-height `View` in `PDFTemplateEngine.tsx`**, not by the sidebar
  column's own `backgroundColor` plus `alignItems: "stretch"`. Flex-stretch fell short of the page bottom on
  short content and didn't repeat per page on multi-page exports.

## DOM↔PDF numeric spec

Both engines follow one spec (pt; DOM px = pt / 0.75, tokens `--text-doc-*` / `--spacing-page-*` in
`global.css`). Body 9/10/11 · secondary (company, dates, contact, skills, table cells) body−1 · heading
11/12/13 weight 600 · name 18/22/26 in `primaryColor` · line height 1.375/1.5/1.625 · page margin 24/36/48 on
every page, never scaled by Size · header→first section 12 · section→section 12 · entry→entry 6, no trailing
margin · bullets 10pt glyph column, 2pt apart. Change a value on both sides or neither.

More silent failure modes (found while aligning the engines):

- **react-pdf counts a View's `marginBottom` when deciding whether to break before it.** A section ending
  within its bottom margin of the page end jumps whole to the next page, leaving page 1 near-empty. Put
  inter-block gaps on `marginTop` (skip the first), as `renderSection`, `entries()` and the chip groups do.
- **`SectionGroup` must flatten nested Fragments.** Builders return `<>{entries()}</>`; if only one level is
  unwrapped, "heading + first item" becomes the whole section and is unbreakable.
- **react-pdf can't wrap a long word cleanly**: textkit breaks only at ASCII spaces or hyphenation points, and
  always prints "-" at the latter. Hyphenation is disabled globally (`fonts.ts`); zero-width spaces don't help.
  Shorten over-wide URL labels with `fitLabel()` (`resolveStyles.ts`) and keep the full URL as the link `src`.
- **Project, certificate and publication links print the address itself**, never a "[Link]" label. The PDF uses `linkText()`
  (`pdf/sections.tsx`), which breaks an address wider than its column with `breakUrl()` (`src/lib/urlLabel.ts`), so a new
  entry style with its own indent needs a case in `titleInset()`. Put one space before it: two leave a "-" at the line end.
- **Never start a `Text` run with punctuation that abuts the previous run's word.** textkit splits syllables
  per run and treats a run boundary not followed by a `" "` as a hyphenation point, so `<Text>name</Text>`
  then `<Text>, next</Text>` prints `name-` at a line end. Keep separators inside the preceding run
  (`"name,"` then `" "`), as `pdfSkills`' `names()` does.
- **A wrapping flex row inside an `alignItems: "center"` parent** is laid out at its unwrapped width; give it
  `alignSelf: "stretch"` (see `ContactLine`).
- **Pagination units must match**: a DOM paginator block is unbreakable, so the PDF counterpart is
  `wrap={false}`. skills units come from `skillBlockSlices` (`engine/skillLayout.ts`, shared by both
  engines): `chips`/`list`/`grid` one block per category, `inline`/`table`/`columns` one block for the
  section (`SINGLE_BLOCK_SKILL_STYLES`; `columns` still lays out rows of N categories inside it — 3 in a
  1-column template, 2 in a main column, 1 in a sidebar — so no row is orphaned on the next page). Experience entries split between bullets
  (`splitEntry` in both `sections.tsx`): head + first bullet, then one `continuation` block per bullet that
  pads its own 2pt top inside the entry's rail/indent; `table`/`label-column` entries stay atomic.
- **Split bullet editors hold the whole list.** Each slice's `BulletListField` gets the full list plus a
  `window`, so Enter/Backspace/Delete work across blocks; a module-level `pendingFocus` hands the caret to the
  slice that renders the target bullet, skipping the hidden (`aria-hidden`) measurement copy, which mounts
  the same field and would otherwise swallow it. Structural edits keep a new empty bullet in the data until
  blur, so its block exists to receive focus.
- **Two-column vertical geometry is the page margin, as in the PDF.** Columns pad `marginPx` top/bottom on
  every page, but start flush under a full-width header on page 0; with `headerSpan: "main"` only the main
  column reserves the header's height. A column padding of its own on top of that pushes the editor's page
  breaks above the export's.
- **Line height has two classes, same in both engines.** Prose (summary, descriptions, bullets, prose skill
  styles, languages, hobbies, citations) uses the body leading — explicit `lineHeight: s.lineHeight` on the PDF
  `Text`, `theme.lineHeight` on the DOM element. Everything else (headings, titles, company, institution,
  dates, chips) uses the font's natural ratio: PDF `Text` with no `lineHeight`, DOM inheriting
  `leading-[normal]` from `DocumentCanvas`. Name is 1.25 in both. A new prose element needs the leading on
  both sides; a new label needs it on neither. A unitless `lineHeight` on a react-pdf `View` resolves against
  that View's own font size (default 18) and then inherits as points — never set it on a View.
- **A block that opens a page keeps its preceding gap.** react-pdf keeps a View's `marginTop` at the top of a
  new page; the DOM renders the gap as a top margin (`pageTopGapClass`) and `groupBlocksIntoPages` counts it.
- **A column's first section is the first that renders.** `renderColumn` (PDF) skips sections whose builder
  returns null before handing out the "first" flag; otherwise an empty section shifts the column down by the
  section gap.
- **Edit-only chrome still takes space in the editor** (empty-field placeholders such as a project's
  "Start - Present", language ×/+Add controls), so on resumes with empty optional fields the editor breaks a
  little earlier than the export.
- **Legacy font names** (Georgia, Garamond, Verdana, Trebuchet MS) resolve through `resolveFontName()`
  (`fonts/registry.ts`) in `fontFamilyCss`, `fontLoader` and `registerPDFFont` alike; every Google spec has an
  italic face (Inter reuses upright, its v4 package has no italic).

## Files

### DOM engine (`src/components/job-v2/engine/`)

| File                              | Purpose                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `templates.ts`                    | `TEMPLATE_CONFIG` (all 19) + `resolveTemplateConfig()`.                                     |
| `types.ts`                        | `TemplateConfig` and the style-axis unions.                                                 |
| `buildSections.ts`                | `buildSections()` — resolves order/visibility/custom sections. Shared by all three engines. |
| `sections.tsx`                    | DOM section registry.                                                                       |
| `TemplateEngine.tsx`              | DOM/WYSIWYG renderer.                                                                       |
| `bulletGlyph.ts`, `photoFrame.ts` | Style primitives shared between DOM and PDF.                                                |
| `skillLayout.ts`, `credits.ts`    | Pure helpers both engines call so pagination units and two-up decisions can't drift.        |

`src/components/job/templates/TemplateRenderer.tsx` dispatches `customization.template` into `TemplateEngine`,
falling back to `modern-minimal` for a legacy/unrecognized value.

### PDF engine (`src/lib/pdf/`)

Mirrors the DOM engine for `@react-pdf/renderer`.

| File                    | Purpose                                                                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PDFTemplateEngine.tsx` | PDF renderer, same `TemplateConfig` input as the DOM engine.                                                                                                                                                                                                  |
| `sections.tsx`          | PDF section registry (the mirror of the DOM one — change both together).                                                                                                                                                                                      |
| `resolveStyles.ts`      | Config → react-pdf style objects.                                                                                                                                                                                                                             |
| `fonts.ts`              | Font registration for PDF output.                                                                                                                                                                                                                             |
| `htmlToPdf.tsx`         | Converts the rich-text HTML stored in resume fields into PDF nodes.                                                                                                                                                                                           |
| `fitScale.ts`           | Backs `Customization.fitToPage` — scales font/spacing to force a single page.                                                                                                                                                                                 |
| `templates/`            | **Cover-letter PDF templates only** — one hand-coded component per letterhead (4), plus `ModernMinimalPDF.tsx` (no longer rendered by export, but don't delete it: `PDFTemplateEngine.tsx` imports `PDFTemplateProps` from it) and `shared/SectionGroup.tsx`. |

> Cover letters have **no shared engine** — they remain one component per template. That is a known gap, and
> it is out of scope for the `resume-template-builder` skill.

### Export

- `src/lib/pdfExport.ts` — PDF export entry point: `build{Resume,CoverLetter}PdfBlob()` (Helvetica retry on font
  errors) + `downloadBlob()`. "Preview PDF" (`job-v2/PdfPreviewModal.tsx`) draws that same blob with pdf.js on
  canvases (worker needs CSP `worker-src 'self' blob:` in `tauri.conf.json`). Filenames come from
  `exportFilename()` → `First_Last_Company_Resume.pdf`.
- `src/lib/txtExport.ts` + `src/lib/resumeToText.ts` — TXT export (the third engine).
- `src/lib/download.ts` — browser/desktop download plumbing.

### Pagination

- `src/lib/paginator.ts` — `groupBlocksIntoPages()`: greedy bin-packing of block heights into pages. **A block
  is never split across a page boundary.** Takes `firstPageReserved` (header height on page 0 only) and
  `gapPx` (inter-block margin, not applied before a page's first block). `pageUsedHeights()` gives each
  page's fill; `useBlockPaginator` exposes the last page's as `lastPageHeight`, which drives the editor-only
  `PageFillHint` (last page < 25% full → "Use <smaller> size" / "Fit to one page").
- `src/hooks/useBlockPaginator.ts` — measures real DOM block heights and feeds the paginator.
- `src/lib/pageDimensions.ts` — page size constants (A4 / Letter).

### Styling inputs

- `src/types/customization.ts` — `Customization` / `SanitizedCustomization`, `DEFAULT_CUSTOMIZATION`,
  `validateCustomization`.
- `src/hooks/useResolveCustomization.ts` — resolves the stored row (including the legacy-scalars →
  `themeJson` fallback described in [data-layer.md](data-layer.md)) into what the engines consume.
- `src/lib/documentSize.ts` — the "Size" control (`ThemeCustomizationPanel.tsx`, replacing the old separate
  Margins/Font Size pickers): five presets (`compact`→`spacious`) that set `fontSize`/`marginSize`/`lineHeight`
  together, plus a `spaceScale` factor for spacing literals. `documentSizeOf()` reverse-maps a customization
  back to a preset name (or `null` if the three values were overridden independently via "Advanced"). The DOM
  engine gets it as `useResolveCustomization()`'s `spaceClass` (`doc-size-*`, a `--spacing` override defined in
  `global.css` — see [app-surface.md](app-surface.md)'s Styling section for why `--spacing` and not inline
  style); the PDF engine gets it as `resolveStyles.ts`'s `spaceScale`, baked into `sp()` alongside `fitScale`.
  Both only ever move spacing between elements — page margins and font-size/line-height are set independently.
- `src/lib/backgrounds/` — page background patterns (`Customization.background`).
- `src/lib/colorUtils.ts`, `src/lib/fontLoader.ts`, `src/lib/fonts/`, `src/lib/theme/` — supporting resolution.

## Adding a template — checklist

1. Add the id to `TemplateType` and a config to `TEMPLATE_CONFIG`.
2. Prefer composing existing axes. Only add a new axis if none can express the look — and then thread it
   through **both** `engine/sections.tsx` and `pdf/sections.tsx`.
3. Give the `AVAILABLE_TEMPLATES` entry a `category`; that alone picks its default cover letter.
4. Bump `covers all N templates` in `tests/lib/templateDistinctness.test.tsx` **and**
   `tests/lib/pdf/templateParity.test.tsx`, then run `npm run test:run` — the distinctness test will fail on
   <3-axis distinctness or a dropped editable field. All 19 templates must pass.
5. Verify rendered output, not just the test.
