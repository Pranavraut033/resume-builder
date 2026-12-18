import type { ResolvedTemplateConfig } from "./types";

/**
 * Skills pagination units, shared by the DOM engine (`engine/sections.tsx`)
 * and the PDF engine (`lib/pdf/sections.tsx`) so one DOM paginator block is
 * always one PDF `wrap={false}` View. Pure, no React.
 *
 * - `inline` / `table`: the whole section is one unit (run-in lines sit 3pt
 *   apart, which the 6pt block gap would undo; the table is one bordered box).
 * - `columns`: the whole section is one unit too (its rows of N categories
 *   laid out side by side never split, so no row is orphaned on the next page).
 * - `chips` / `list` / `grid`: one unit per category.
 */
type SkillStyle = ResolvedTemplateConfig["skillStyle"];

export const SINGLE_BLOCK_SKILL_STYLES: ReadonlySet<SkillStyle> = new Set([
  "inline",
  "table",
  "columns",
]);

/** Whether the Skills section renders in a 2-column template's sidebar
 * (column 0). `column` is the section instance's resolved column (honours the
 * user's per-resume override); falls back to the template default. */
export function skillsInSidebar(
  config: ResolvedTemplateConfig,
  column: 0 | 1 | undefined
): boolean {
  if (config.columns !== 2) return false;
  return (column ?? config.sectionColumn?.skills ?? 0) === 0;
}

/** Categories per row for `columns`: 3 across in a 1-column template, 2 in a
 * 2-column template's main column, 1 in a sidebar. */
export function skillColumnsPerRow(
  config: ResolvedTemplateConfig,
  column: 0 | 1 | undefined
): 1 | 2 | 3 {
  if (config.columns === 1) return 3;
  return skillsInSidebar(config, column) ? 1 : 2;
}

/** `grid` (label | value rows) needs width for its 25% label column; in a
 * sidebar it falls back to the stacked `list` shape. */
export function skillGridStacked(
  config: ResolvedTemplateConfig,
  column: 0 | 1 | undefined
): boolean {
  return skillsInSidebar(config, column);
}

/** Splits skill groups into pagination units (see the module comment).
 * Always returns at least one (possibly empty) unit. */
export function skillBlockSlices<T>(
  groups: T[],
  config: ResolvedTemplateConfig,
  column: 0 | 1 | undefined
): T[][] {
  const style = config.skillStyle;
  if (groups.length === 0 || SINGLE_BLOCK_SKILL_STYLES.has(style)) {
    return [groups];
  }
  const size = style === "columns" ? skillColumnsPerRow(config, column) : 1;
  const slices: T[][] = [];
  for (let i = 0; i < groups.length; i += size) {
    slices.push(groups.slice(i, i + size));
  }
  return slices;
}
