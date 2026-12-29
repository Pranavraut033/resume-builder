import { Fragment } from "react";

import { EditableDateRange } from "@/components/job-v2/resume/EditableDateRange";
import { EditableLink } from "@/components/job-v2/resume/EditableLink";
import { EditableText } from "@/components/job-v2/resume/EditableText";
import { ListSectionId } from "@/components/job-v2/resume/InlineEditContext";
import { LanguageField } from "@/components/job-v2/resume/LanguageField";
import cn from "@/lib/cn";
import { formatDateRange } from "@/lib/date";
import { isHtml, htmlToPlainText } from "@/lib/htmlUtils";
import { languageLevelLabel, parseLanguageLevel } from "@/lib/languageLevel";
import { urlLabel } from "@/lib/urlLabel";

import { bulletGlyph } from "./bulletGlyph";
import { creditsTwoUp } from "./credits";
import {
  skillBlockSlices,
  skillColumnsPerRow,
  skillGridStacked,
} from "./skillLayout";
import {
  Block,
  DomSectionBuilder,
  ResolvedTemplateConfig,
  ResolvedTheme,
  SectionRegistryEntry,
  TxtSectionBuilder,
} from "./types";

import type { HeadingStyle } from "@/types/customization";
import type { ResumeJSON, Skill } from "@/types/resume";
import type { ReactNode } from "react";

/** Year shown in a credits row's left column: the end year, else the start year. */
function creditsYear(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): string {
  const match = /^(\d{4})/.exec(endDate || startDate || "");
  return match ? match[1] : "";
}

/**
 * One `entryStyle: "credits"` row: `Year │ **Title** — venue  trailing`. The
 * year sits in a fixed 48px (36pt) meta-size column in the secondary colour;
 * venue and trailing text (description, edit-only date picker) follow the bold
 * title in the secondary colour. Mirror: `PdfCreditsRow` in pdf/sections.tsx.
 */
function creditsRow({
  theme,
  year,
  title,
  venue,
  trailing,
  hasTrailing,
}: {
  theme: ResolvedTheme;
  year: string;
  title: ReactNode;
  venue?: ReactNode;
  trailing?: ReactNode;
  hasTrailing?: boolean;
}) {
  return (
    <div className="flex gap-2">
      <span
        className={cn("w-12 shrink-0", theme.metaSize)}
        style={{ color: theme.secondaryColor }}
      >
        {year}
      </span>
      <div
        className={cn("min-w-0 flex-1 border-l pl-2", theme.textSize)}
        style={{ borderColor: theme.secondaryColor + "40" }}
      >
        <span className="font-semibold">{title}</span>
        {venue && (
          <span style={{ color: theme.secondaryColor }}>
            {" — "}
            {venue}
          </span>
        )}
        {hasTrailing && (
          <span
            className={theme.lineHeight}
            style={{ color: theme.secondaryColor }}
          >
            {" "}
            {trailing}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * One page-break unit of an `entryStyle: "table"` (bjet-professional) or
 * `"label-column"` (europass-classic) entry — `splitEntry`'s `wrap`, so a
 * long entry breaks between bullets instead of moving whole. `head` is the
 * first unit (title row, dates), `final` the last (closing border/padding);
 * vertical cell padding sits on those edges only so units butt together.
 * Plain `<div>`s, not `<table>` rows — each unit sits inside EditableItem's
 * wrapper `<div>` (TemplateEngine.tsx), where table rows would be invalid
 * HTML and break contenteditable. Mirror: `PdfTableUnit` in pdf/sections.tsx.
 *
 * - "boxed" (table): a bordered box — one tinted head row
 *   "Role — Company │ dates", then a label│value body row (`w-20` = 60pt
 *   label) holding description + bullets.
 * - "label" (label-column, the Europass layout): dates in a grey label band
 *   (22%, never narrower than "Jan 2020 – Present" at meta size), title and
 *   body in the value cell — one row per entry.
 */
function TableUnit({
  variant,
  theme,
  head,
  final,
  title,
  dates,
  label = "Details",
  children,
}: {
  variant: "boxed" | "label";
  theme: ResolvedTheme;
  head: boolean;
  final: boolean;
  title: ReactNode;
  dates: ReactNode;
  label?: string;
  /** Body; omit for an entry with no description/bullets. */
  children?: ReactNode;
}) {
  const borderColor = theme.secondaryColor + "40";
  const padY = cn(head && "pt-1", final && "pb-1");
  if (variant === "label") {
    return (
      <div className="flex">
        <div
          className={cn(
            "w-[22%] min-w-[10.5em] shrink-0 px-2 text-right",
            theme.metaSize,
            padY
          )}
          style={{ backgroundColor: theme.secondaryColor + "14" }}
        >
          {head ? dates : null}
        </div>
        <div className={cn("min-w-0 flex-1 pl-3", padY)}>
          {head ? title : null}
          {children}
        </div>
      </div>
    );
  }
  const tint = theme.accentColor + "20";
  return (
    <div
      className={cn("border-x", head && "border-t", final && "border-b")}
      style={{ borderColor }}
    >
      {head && (
        <div
          className={cn("flex", children ? "border-b" : "")}
          style={{ backgroundColor: tint, borderColor }}
        >
          <div className="min-w-0 flex-1 p-1">{title}</div>
          {dates && (
            <div
              className={cn("shrink-0 border-l p-1 text-right", theme.metaSize)}
              style={{ borderColor, color: theme.secondaryColor }}
            >
              {dates}
            </div>
          )}
        </div>
      )}
      {children && (
        <div className="flex">
          <div
            className={cn(
              "w-20 shrink-0 border-r px-1 font-semibold",
              theme.metaSize,
              padY
            )}
            style={{ backgroundColor: tint, borderColor }}
          >
            {head ? label : null}
          </div>
          <div className={cn("min-w-0 flex-1 px-1", padY)}>{children}</div>
        </div>
      )}
    </div>
  );
}

/** "Lead — sub" title line of a `TableUnit` head (role bold in accent). */
function tableTitle(
  theme: ResolvedTheme,
  lead: ReactNode,
  sub?: ReactNode
): ReactNode {
  return (
    <p className={theme.textSize}>
      <span className="font-semibold" style={{ color: theme.accentColor }}>
        {lead}
      </span>
      {sub ? (
        <>
          {" — "}
          {sub}
        </>
      ) : null}
    </p>
  );
}

export const LIST_SECTIONS: readonly ListSectionId[] = [
  "experience",
  "education",
  "projects",
  "certifications",
  "publications",
  "volunteer",
  "awards",
];
export const isListSection = (key: string): key is ListSectionId =>
  (LIST_SECTIONS as readonly string[]).includes(key);

// Each builder is the per-section block-construction logic lifted verbatim
// from the old per-template duplication (originally ~80% of every ~850-line
// template file) — kept as ONE copy here instead of nine.

const summary: DomSectionBuilder = ({ resume, theme, edit }) => {
  if (!resume.summary && !edit.editable) return [];
  return [
    {
      sectionKey: "summary",
      node: (
        <p className={`${theme.textSize} ${theme.lineHeight}`}>
          <EditableText
            value={resume.summary}
            onCommit={(v) => edit.updateSummary(v)}
            fieldType="textarea"
            placeholder="Write a short professional summary…"
          />
        </p>
      ),
    },
  ];
};

/** Shared achievements/bullet-list renderer — one `EditableText` over the
 * newline-joined string, `renderDisplay` swaps only the glyph/list-style so
 * the edit surface (a single bullet-mode textarea) never changes shape. */
function achievementsField({
  items,
  all = items,
  offset = 0,
  onCommit,
  theme,
  bulletStyle,
  editable,
  focusKey,
}: {
  /** The slice this field shows (the whole list unless the entry is split). */
  items: string[];
  /** The entry's full list — what the editor holds and commits. */
  all?: string[];
  /** Index of `items[0]` within `all`. */
  offset?: number;
  onCommit: (items: string[]) => void;
  theme: ResolvedTheme;
  bulletStyle: ResolvedTemplateConfig["bulletStyle"];
  editable: boolean;
  focusKey?: string;
}) {
  if (items.length === 0 && !editable) return null;
  return (
    <EditableText
      // Editing: every slice holds the full list (so Enter/Backspace/Delete
      // work across blocks) and shows only its own bullets. Remount on any
      // list change so each slice's local state matches the committed list.
      key={offset + ":" + all.join("\n")}
      value={(editable ? all : items).join("\n")}
      onCommit={(v) => onCommit(v.split("\n"))}
      focusKey={focusKey}
      bulletWindow={
        editable ? [offset, offset + Math.max(1, items.length)] : undefined
      }
      fieldType="bullet"
      // Same leading and 2pt gap as the display list and the PDF.
      className={`${theme.textSize} ${theme.lineHeight} space-y-[2.667px]`}
      placeholder="Add bullet points, one per line…"
      renderDisplay={(v) => (
        <ul
          className={`${theme.textSize} ${theme.lineHeight} list-none space-y-[2.667px]`}
        >
          {v
            .split("\n")
            .filter(Boolean)
            .map((a, i) => (
              <li key={i} className="flex">
                <span
                  className="w-[13.333px] shrink-0"
                  style={{ color: theme.accentColor }}
                >
                  {bulletGlyph(bulletStyle)}
                </span>
                <span className="min-w-0 flex-1">{a}</span>
              </li>
            ))}
        </ul>
      )}
    />
  );
}

/** Splits one entry into paginator blocks so a page may break between its
 * bullets: the head block (`headBody` + first bullet, keeps `itemIndex`) then
 * one `continuation` block per remaining bullet. ≤1 bullets stays one block.
 * `wrap` is the entry's container (rail / marker indent / date column), applied
 * to every block — `head` is true only on the first (dots live there), `final`
 * only on the last (the entry's bottom padding goes there). Mirrors the PDF
 * `splitEntry` in lib/pdf/sections.tsx. */
function splitEntry({
  sectionKey,
  itemIndex,
  tight,
  items,
  field,
  headBody,
  wrap,
}: {
  sectionKey: string;
  itemIndex: number;
  tight?: boolean;
  items: string[];
  field: (slice: string[], offset: number) => ReactNode;
  headBody: (bullets: ReactNode) => ReactNode;
  wrap: (body: ReactNode, edge: { head: boolean; final: boolean }) => ReactNode;
}): Block[] {
  if (items.length <= 1) {
    return [
      {
        sectionKey,
        itemIndex,
        tight,
        node: wrap(headBody(field(items, 0)), { head: true, final: true }),
      },
    ];
  }
  return [
    {
      sectionKey,
      itemIndex,
      tight,
      node: wrap(headBody(field(items.slice(0, 1), 0)), {
        head: true,
        final: false,
      }),
    },
    ...items.slice(1).map(
      (item, k): Block => ({
        sectionKey,
        tight,
        continuation: true,
        node: wrap(<div className="pt-[2.667px]">{field([item], k + 1)}</div>, {
          head: false,
          final: k === items.length - 2,
        }),
      })
    ),
  ];
}

/** Wraps an `EditableDateRange` in a tinted pill when `dateStyle === "badge"`, otherwise leaves it as secondary-colored plain text. */
function dateNode({
  dates,
  theme,
  dateStyle,
  textSize,
}: {
  dates: ReactNode;
  theme: ResolvedTheme;
  dateStyle: ResolvedTemplateConfig["dateStyle"];
  textSize: string;
}) {
  if (dateStyle === "badge") {
    return (
      <span
        className={`${textSize} shrink-0 rounded-full px-3 py-1`}
        style={{
          backgroundColor: theme.primaryColor + "1a",
          color: theme.primaryColor,
        }}
      >
        {dates}
      </span>
    );
  }
  return (
    <span
      className={`${textSize} shrink-0`}
      style={{ color: theme.secondaryColor }}
    >
      {dates}
    </span>
  );
}

/** Secondary line of a timeline / marker head: "Company · dates" on one line
 * (so the head is role + this line, 2 lines not 3). `dateStyle: "badge"`
 * swaps the " · " for the tinted pill. Mirror: `pdfMetaWithDate`. */
function metaWithDate({
  lead,
  dates,
  theme,
  dateStyle,
}: {
  lead: ReactNode;
  dates: ReactNode;
  theme: ResolvedTheme;
  dateStyle: ResolvedTemplateConfig["dateStyle"];
}) {
  if (dateStyle === "badge" && dates) {
    return (
      <div
        className={`${theme.metaSize} flex flex-wrap items-center gap-x-2`}
        style={{ color: theme.secondaryColor }}
      >
        <span>{lead}</span>
        {dateNode({ dates, theme, dateStyle, textSize: theme.metaSize })}
      </div>
    );
  }
  return (
    <p className={`${theme.metaSize}`} style={{ color: theme.secondaryColor }}>
      {lead}
      {dates ? (
        <>
          {" · "}
          {dates}
        </>
      ) : null}
    </p>
  );
}

/** Stack the title block over the date only in a 2-column template's
 * sidebar (column 0); the main column is wide enough for one row. */
const isStackedHead = (
  config: ResolvedTemplateConfig,
  column: 0 | 1 | undefined
) => config.columns > 1 && column === 0;

const experience: DomSectionBuilder = ({
  resume,
  theme,
  edit,
  config,
  instance,
}) =>
  resume.experience.flatMap((exp, expIndex): Block[] => {
    const entryStyle = config.entryStyle;
    const stackedHead = isStackedHead(config, instance.column);
    const dates = (
      <EditableDateRange
        startDate={exp.startDate}
        endDate={exp.endDate}
        dateFormat={theme.dateFormat}
        onCommitStart={(v) => edit.updateExperience(expIndex, { startDate: v })}
        onCommitEnd={(v) => edit.updateExperience(expIndex, { endDate: v })}
      />
    );

    // One bullet editor per slice of the list; a split entry shows one
    // slice per block (see `splitEntry`).
    const field = (slice: string[], offset: number) =>
      achievementsField({
        items: slice,
        all: exp.achievements,
        offset,
        onCommit: (items) => edit.updateExperienceAchievements(expIndex, items),
        theme,
        bulletStyle: config.bulletStyle,
        editable: edit.editable,
        focusKey: `experience:${expIndex}`,
      });

    if (entryStyle === "compact" || entryStyle === "credits") {
      return splitEntry({
        sectionKey: "experience",
        itemIndex: expIndex,
        items: exp.achievements,
        field,
        wrap: (body) => <div>{body}</div>,
        headBody: (bullets) => (
          <>
            <p className={`${theme.textSize}`}>
              <span
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                <EditableText
                  value={exp.role}
                  onCommit={(v) => edit.updateExperience(expIndex, { role: v })}
                  placeholder="Role"
                />
              </span>
              {" — "}
              <EditableText
                value={exp.company}
                onCommit={(v) =>
                  edit.updateExperience(expIndex, { company: v })
                }
                placeholder="Company"
              />
              <span style={{ color: theme.secondaryColor }}>
                {"  ·  "}
                {dates}
              </span>
            </p>
            {(exp.description || edit.editable) && (
              <div className={`${theme.textSize} ${theme.lineHeight}`}>
                <EditableText
                  value={exp.description}
                  onCommit={(v) =>
                    edit.updateExperience(expIndex, { description: v })
                  }
                  fieldType="richtext"
                  placeholder="Describe your role…"
                />
              </div>
            )}
            {bullets}
          </>
        ),
      });
    }

    if (
      entryStyle === "timeline" ||
      entryStyle === "marker" ||
      entryStyle === "date-column"
    ) {
      const roleField = (
        <EditableText
          value={exp.role}
          onCommit={(v) => edit.updateExperience(expIndex, { role: v })}
          placeholder="Role"
        />
      );
      const companyField = (
        <EditableText
          value={exp.company}
          onCommit={(v) => edit.updateExperience(expIndex, { company: v })}
          placeholder="Company"
        />
      );
      // PDF: marginTop sp(1.5), marginBottom sp(3) only before bullets.
      const description = (exp.description || edit.editable) && (
        <div
          className={cn(
            theme.textSize,
            theme.lineHeight,
            "mt-0.5",
            exp.achievements.length > 0 && "mb-1"
          )}
        >
          <EditableText
            value={exp.description}
            onCommit={(v) =>
              edit.updateExperience(expIndex, { description: v })
            }
            fieldType="richtext"
            placeholder="Describe your role…"
          />
        </div>
      );

      // "timeline" draws a continuous rail with a dot on each entry (rail
      // segments butt together via `tight` on the Block, see below); "marker"
      // (creative-modern) drops the rail for a floating dot; "date-column"
      // (european-modern/french-elegant) moves the date into its own narrow
      // left column, ruled off the entry body by a thin vertical line.
      // Every unit repeats the container; the dot / date live on the head
      // only, the entry's bottom padding on the final unit only, so a rail
      // or date-column rule stays continuous across a page break.
      // timeline and marker share a 2-line head: role, then "Company ·
      // dates" (badge-aware); only the container differs.
      const body = (bullets: ReactNode) =>
        entryStyle === "date-column" ? (
          <>
            <h3 className="font-semibold" style={{ color: theme.accentColor }}>
              {roleField}
            </h3>
            <p
              className={`${theme.metaSize}`}
              style={{ color: theme.secondaryColor }}
            >
              {companyField}
            </p>
            {description}
            {bullets}
          </>
        ) : (
          <>
            <h3 className="font-semibold" style={{ color: theme.accentColor }}>
              {roleField}
            </h3>
            {metaWithDate({
              lead: companyField,
              dates,
              theme,
              dateStyle: config.dateStyle,
            })}
            {description}
            {bullets}
          </>
        );

      return splitEntry({
        sectionKey: "experience",
        itemIndex: expIndex,
        tight:
          entryStyle === "timeline" || entryStyle === "date-column"
            ? true
            : undefined,
        items: exp.achievements,
        field,
        headBody: body,
        wrap: (inner, { head, final }) =>
          entryStyle === "timeline" ? (
            <div
              className={`relative border-l-2 pl-4 ${final ? "pb-2" : ""}`}
              style={{ borderColor: theme.accentColor }}
            >
              {head && (
                <span
                  className="absolute top-1.5 -left-[5px] h-2 w-2 rounded-full"
                  style={{ backgroundColor: theme.accentColor }}
                />
              )}
              {inner}
            </div>
          ) : entryStyle === "date-column" ? (
            <div className={`flex gap-3 ${final ? "pb-2" : ""}`}>
              <div
                className={`w-24 shrink-0 text-right ${theme.metaSize}`}
                style={{ color: theme.accentColor }}
              >
                {head ? dates : null}
              </div>
              <div
                className="flex-1 border-l pl-3"
                style={{ borderColor: theme.secondaryColor + "40" }}
              >
                {inner}
              </div>
            </div>
          ) : (
            <div className="relative pl-5">
              {head && (
                <span
                  className="absolute top-1.5 left-0 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: theme.accentColor }}
                />
              )}
              {inner}
            </div>
          ),
      });
    }

    if (entryStyle === "table" || entryStyle === "label-column") {
      const variant = entryStyle === "label-column" ? "label" : "boxed";
      const hasBody =
        !!exp.description || edit.editable || exp.achievements.length > 0;
      const title = tableTitle(
        theme,
        <EditableText
          value={exp.role}
          onCommit={(v) => edit.updateExperience(expIndex, { role: v })}
          placeholder="Role"
        />,
        (exp.company || edit.editable) && (
          <EditableText
            value={exp.company}
            onCommit={(v) => edit.updateExperience(expIndex, { company: v })}
            placeholder="Company"
          />
        )
      );
      return splitEntry({
        sectionKey: "experience",
        itemIndex: expIndex,
        items: exp.achievements,
        field,
        headBody: (bullets) => (
          <>
            {(exp.description || edit.editable) && (
              // PDF: marginBottom sp(3) only before bullets.
              <div
                className={cn(
                  theme.textSize,
                  theme.lineHeight,
                  exp.achievements.length > 0 && "mb-1"
                )}
              >
                <EditableText
                  value={exp.description}
                  onCommit={(v) =>
                    edit.updateExperience(expIndex, { description: v })
                  }
                  fieldType="richtext"
                  placeholder="Describe your role…"
                />
              </div>
            )}
            {bullets}
          </>
        ),
        wrap: (body, { head, final }) => (
          <TableUnit
            variant={variant}
            theme={theme}
            head={head}
            final={final}
            title={title}
            dates={dates}
          >
            {hasBody ? body : undefined}
          </TableUnit>
        ),
      });
    }

    return splitEntry({
      sectionKey: "experience",
      itemIndex: expIndex,
      items: exp.achievements,
      field,
      wrap: (body) => <div>{body}</div>,
      headBody: (bullets) => (
        <>
          <div
            className={cn(
              "mb-0.5 flex items-start justify-between",
              stackedHead ? "flex-col" : "gap-4"
            )}
          >
            <div>
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                <EditableText
                  value={exp.role}
                  onCommit={(v) => edit.updateExperience(expIndex, { role: v })}
                  placeholder="Role"
                />
              </h3>
              <p
                className={`${theme.metaSize}`}
                style={{ color: theme.secondaryColor }}
              >
                <EditableText
                  value={exp.company}
                  onCommit={(v) =>
                    edit.updateExperience(expIndex, { company: v })
                  }
                  placeholder="Company"
                />
              </p>
            </div>
            {dateNode({
              dates,
              theme,
              dateStyle: config.dateStyle,
              textSize: theme.metaSize,
            })}
          </div>
          {(exp.description || edit.editable) && (
            // PDF: marginBottom sp(3) only before bullets.
            <div
              className={cn(
                theme.textSize,
                theme.lineHeight,
                exp.achievements.length > 0 && "mb-1"
              )}
            >
              <EditableText
                value={exp.description}
                onCommit={(v) =>
                  edit.updateExperience(expIndex, { description: v })
                }
                fieldType="richtext"
                placeholder="Describe your role…"
              />
            </div>
          )}
          {bullets}
        </>
      ),
    });
  });

const projects: DomSectionBuilder = ({ resume, theme, edit, config }) =>
  resume.projects.map((project, projectIndex): Block => {
    const entryStyle = config.entryStyle;
    const nameField = (
      <EditableText
        value={project.name}
        onCommit={(v) => edit.updateProject(projectIndex, { name: v })}
        placeholder="Project name"
      />
    );
    const urlLinkField = (project.url || edit.editable) && (
      <>
        {" "}
        <EditableLink
          href={project.url ?? ""}
          onCommit={(v) => edit.updateProject(projectIndex, { url: v })}
          placeholder="https://…"
          className={`${theme.metaSize} ml-1 font-normal wrap-anywhere hover:underline`}
          style={{ color: theme.secondaryColor }}
        >
          {urlLabel(project.url ?? "")}
        </EditableLink>
      </>
    );
    const descriptionField = (
      <EditableText
        value={project.description}
        onCommit={(v) => edit.updateProject(projectIndex, { description: v })}
        fieldType="richtext"
        placeholder="Describe the project…"
      />
    );
    const dateRangeField = (project.startDate ||
      project.endDate ||
      edit.editable) && (
      <EditableDateRange
        startDate={project.startDate ?? null}
        endDate={project.endDate ?? null}
        dateFormat={theme.dateFormat}
        onCommitStart={(v) =>
          edit.updateProject(projectIndex, { startDate: v })
        }
        onCommitEnd={(v) => edit.updateProject(projectIndex, { endDate: v })}
      />
    );
    const technologiesField = project.technologies.length > 0 && (
      <div
        className={`${theme.metaSize}`}
        style={{ color: theme.secondaryColor }}
      >
        <span className="font-medium">Technologies:</span>{" "}
        {project.technologies.map((tech, i) => (
          <span key={i}>
            {i > 0 && ", "}
            <EditableText
              value={tech}
              onCommit={(v) => {
                const next = project.technologies.map((t, ti) =>
                  ti === i ? v : t
                );
                edit.updateProjectTechnologies(projectIndex, next);
              }}
              placeholder="Tech"
            />
          </span>
        ))}
      </div>
    );

    if (entryStyle === "credits") {
      const venueTech = project.technologies.length > 0 && (
        <>
          {project.technologies.map((tech, i) => (
            <span key={i}>
              {i > 0 && ", "}
              <EditableText
                value={tech}
                onCommit={(v) => {
                  const next = project.technologies.map((t, ti) =>
                    ti === i ? v : t
                  );
                  edit.updateProjectTechnologies(projectIndex, next);
                }}
                placeholder="Tech"
              />
            </span>
          ))}
        </>
      );
      return {
        sectionKey: "projects",
        itemIndex: projectIndex,
        node: creditsRow({
          theme,
          year: creditsYear(project.startDate, project.endDate),
          title: (
            <>
              {nameField}
              {urlLinkField}
            </>
          ),
          venue: venueTech,
          trailing: (
            <>
              {edit.editable && dateRangeField && <> {dateRangeField}</>}
              {(project.description || edit.editable) && (
                <> {descriptionField}</>
              )}
            </>
          ),
          hasTrailing: edit.editable || !!project.description,
        }),
      };
    }

    if (entryStyle === "compact") {
      const compactTechField = project.technologies.length > 0 && (
        <span style={{ color: theme.secondaryColor }}>
          {"  ·  "}
          {project.technologies.map((tech, i) => (
            <span key={i}>
              {i > 0 && ", "}
              <EditableText
                value={tech}
                onCommit={(v) => {
                  const next = project.technologies.map((t, ti) =>
                    ti === i ? v : t
                  );
                  edit.updateProjectTechnologies(projectIndex, next);
                }}
                placeholder="Tech"
              />
            </span>
          ))}
        </span>
      );
      return {
        sectionKey: "projects",
        itemIndex: projectIndex,
        node: (
          <div>
            <p className={`${theme.textSize}`}>
              <span
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {nameField}
              </span>
              {urlLinkField}
              {compactTechField}
              {dateRangeField && (
                <span style={{ color: theme.secondaryColor }}>
                  {"  ·  "}
                  {dateRangeField}
                </span>
              )}
            </p>
            {(project.description || edit.editable) && (
              <div className={`${theme.textSize} ${theme.lineHeight}`}>
                {descriptionField}
              </div>
            )}
          </div>
        ),
      };
    }

    if (
      entryStyle === "timeline" ||
      entryStyle === "marker" ||
      entryStyle === "date-column"
    ) {
      // Badge-aware date line (flex: a badge's padding takes space, as in
      // the PDF). Timeline puts it above the name, marker below.
      const dateLine = (extra?: string) =>
        dateRangeField && (
          <div className={cn("flex", extra)}>
            {dateNode({
              dates: dateRangeField,
              theme,
              dateStyle: config.dateStyle,
              textSize: theme.metaSize,
            })}
          </div>
        );
      // PDF: marginTop sp(1.5), marginBottom sp(3) only before technologies.
      const descriptionClass = cn(
        theme.textSize,
        theme.lineHeight,
        "mt-0.5",
        project.technologies.length > 0 && "mb-1"
      );
      return {
        sectionKey: "projects",
        itemIndex: projectIndex,
        tight:
          entryStyle === "timeline" || entryStyle === "date-column"
            ? true
            : undefined,
        node:
          entryStyle === "timeline" ? (
            <div
              className="relative border-l-2 pb-2 pl-4"
              style={{ borderColor: theme.accentColor }}
            >
              <span
                className="absolute top-1.5 -left-[5px] h-2 w-2 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
              {dateLine("mb-0.5")}
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {nameField}
                {urlLinkField}
              </h3>
              <div className={descriptionClass}>{descriptionField}</div>
              {technologiesField}
            </div>
          ) : entryStyle === "date-column" ? (
            <div className="flex gap-3 pb-2">
              <div
                className={`w-24 shrink-0 text-right ${theme.metaSize}`}
                style={{ color: theme.accentColor }}
              >
                {dateRangeField}
              </div>
              <div
                className="flex-1 border-l pl-3"
                style={{ borderColor: theme.secondaryColor + "40" }}
              >
                <h3
                  className="font-semibold"
                  style={{ color: theme.accentColor }}
                >
                  {nameField}
                  {urlLinkField}
                </h3>
                <div className={descriptionClass}>{descriptionField}</div>
                {technologiesField}
              </div>
            </div>
          ) : (
            <div className="relative pl-5">
              <span
                className="absolute top-1.5 left-0 h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {nameField}
                {urlLinkField}
              </h3>
              {dateLine()}
              <div className={descriptionClass}>{descriptionField}</div>
              {technologiesField}
            </div>
          ),
      };
    }

    if (entryStyle === "table" || entryStyle === "label-column") {
      const variant = entryStyle === "label-column" ? "label" : "boxed";
      const hasBody =
        !!project.description ||
        edit.editable ||
        project.technologies.length > 0;
      return {
        sectionKey: "projects",
        itemIndex: projectIndex,
        node: (
          <TableUnit
            variant={variant}
            theme={theme}
            head
            final
            title={tableTitle(
              theme,
              <>
                {nameField}
                {urlLinkField}
              </>
            )}
            dates={dateRangeField}
          >
            {hasBody ? (
              <>
                {/* PDF: marginBottom sp(3) only before technologies. */}
                <div
                  className={cn(
                    theme.textSize,
                    theme.lineHeight,
                    project.technologies.length > 0 && "mb-1"
                  )}
                >
                  {descriptionField}
                </div>
                {technologiesField}
              </>
            ) : undefined}
          </TableUnit>
        ),
      };
    }

    return {
      sectionKey: "projects",
      itemIndex: projectIndex,
      node: (
        <div>
          <h3 className="font-semibold" style={{ color: theme.accentColor }}>
            {nameField}
            {urlLinkField}
          </h3>
          {dateRangeField && (
            // flex: a badge's padding takes space, as in the PDF.
            <div className="flex">
              {dateNode({
                dates: dateRangeField,
                theme,
                dateStyle: config.dateStyle,
                textSize: theme.metaSize,
              })}
            </div>
          )}
          <div className={`${theme.textSize} ${theme.lineHeight} mb-1`}>
            {descriptionField}
          </div>
          {technologiesField}
        </div>
      ),
    };
  });

/** A run of skills sharing the same (optional) category, in first-seen order. */
interface SkillGroup {
  category?: string;
  skills: Skill[];
}

/**
 * Groups skills by `category` in first-seen order; skills with no category
 * form a single trailing implicit group with no heading.
 */
function groupSkills(skills: Skill[]): SkillGroup[] {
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

/**
 * Serializes grouped skills into the editable text syntax:
 * `Category: *PrimarySkill, secondarySkill | Category2: skill`
 */
function serializeSkillsForEdit(skills: Skill[]): string {
  return groupSkills(skills)
    .map((group) => {
      const list = group.skills
        .map((s) => (s.tier === "primary" ? `*${s.name}` : s.name))
        .join(", ");
      return group.category ? `${group.category}: ${list}` : list;
    })
    .join(" | ");
}

/** Inverse of {@link serializeSkillsForEdit}. */
function parseSkillsFromEdit(text: string): Skill[] {
  return text
    .split("|")
    .flatMap((segment) => {
      const colonIndex = segment.indexOf(":");
      const hasCategory = colonIndex !== -1;
      const category = hasCategory ? segment.slice(0, colonIndex).trim() : null;
      const skillsPart = hasCategory ? segment.slice(colonIndex + 1) : segment;
      return skillsPart
        .split(",")
        .map((raw) => raw.trim())
        .filter(Boolean)
        .map((raw): Skill => {
          const primary = raw.startsWith("*");
          const name = primary ? raw.slice(1).trim() : raw;
          return { name, category, tier: primary ? "primary" : null };
        });
    })
    .filter((s) => s.name.length > 0);
}

/** Resolves which heading style a skill category label should mirror. */
function skillsHeadingStyle(config: ResolvedTemplateConfig): HeadingStyle {
  const inSidebar = config.columns > 1 && config.sectionColumn?.skills === 0;
  return inSidebar ? config.headingSidebar : config.heading;
}

function skillLabelClassFor(headingStyle: HeadingStyle): string {
  switch (headingStyle) {
    case "uppercase":
      return "uppercase tracking-wide";
    case "serif":
      return "font-serif italic";
    default:
      return "";
  }
}

/** A skill category label styled as a scaled-down section heading — bold,
 * matching the template's heading typography, with the skill list meant to
 * sit directly underneath (tight margin, no side-by-side column). Templates
 * whose heading is "accent-rule" get a short 20%-width underline instead of
 * the section heading's full-width rule. */
function SkillLabel({
  category,
  headingStyle,
  color,
}: {
  category: string;
  headingStyle: HeadingStyle;
  color: string;
}) {
  return (
    <div className="mb-0.5">
      <div
        className={cn("font-bold", skillLabelClassFor(headingStyle))}
        style={{ color }}
      >
        {category}
      </div>
      {headingStyle === "accent-rule" && (
        <div
          className="mt-0.5"
          style={{ width: "20%", borderBottomWidth: 2, borderColor: color }}
        />
      )}
    </div>
  );
}

/** A category's skills as comma-separated prose; primary skills bold. */
function SkillNames({ skills }: { skills: Skill[] }) {
  return (
    <>
      {skills.map((s, si) => (
        <span key={si}>
          {si > 0 && ", "}
          {s.tier === "primary" ? <strong>{s.name}</strong> : s.name}
        </span>
      ))}
    </>
  );
}

/** Static class names (Tailwind can't see a template literal). */
const SKILL_COLUMNS_CLASS: Record<1 | 2 | 3, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
};

/** Renders ONE skills pagination unit per `skillStyle` — a purely
 * `renderDisplay` alternative to the always-on inline text. `blockIndex`
 * picks the unit from `skillBlockSlices` (shared with the PDF engine): the
 * whole section for `inline`/`table`, one row of N categories for `columns`,
 * one category for `chips`/`list`/`grid`. The edit surface itself stays the
 * single textarea over the whole serialized string (see
 * `serializeSkillsForEdit`/`parseSkillsFromEdit`); only the display is
 * sliced. Shapes:
 * - `inline`: run-in "**Label:** a, b, c", one line per category.
 * - `grid`: label | value rows (25% label column); stacked in a sidebar.
 * - `columns`: categories 3 across (1-column template), 2 (main column) or
 *   1 (sidebar), each a stacked label above its list.
 * - `list`: stacked label above the list. */
function skillsGroupDisplay(
  raw: string,
  blockIndex: number,
  theme: ResolvedTheme,
  config: ResolvedTemplateConfig,
  column: 0 | 1
) {
  const skillStyle = config.skillStyle;
  const groups =
    skillBlockSlices(groupSkills(parseSkillsFromEdit(raw)), config, column)[
      blockIndex
    ] ?? [];
  const headingStyle = skillsHeadingStyle(config);
  const labelClass = skillLabelClassFor(headingStyle);

  const stacked = (group: SkillGroup, key: number) => (
    <div key={key}>
      {group.category && (
        <SkillLabel
          category={group.category}
          headingStyle={headingStyle}
          color={theme.primaryColor}
        />
      )}
      <div className={theme.lineHeight}>
        <SkillNames skills={group.skills} />
      </div>
    </div>
  );

  if (skillStyle === "chips") {
    return (
      <div className="flex flex-col gap-2">
        {groups.map((group, gi) => (
          <div key={gi}>
            {group.category && (
              <SkillLabel
                category={group.category}
                headingStyle={headingStyle}
                color={theme.primaryColor}
              />
            )}
            <div className="flex flex-wrap gap-1.5">
              {group.skills.map((s, si) => (
                <span
                  key={si}
                  className="rounded-full px-1 py-0.5"
                  style={{
                    backgroundColor: theme.accentColor + "1a",
                    color: theme.accentColor,
                  }}
                >
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (skillStyle === "table") {
    // bjet-professional: two ROWS per category (a coloured label bar, then
    // the skills underneath) — deliberately bespoke, not `TableUnit` (the
    // "table" entryStyle's entry box), so the two stay independent.
    const borderColor = theme.secondaryColor + "40";
    return (
      <div
        className="overflow-hidden rounded-md border"
        style={{ borderColor }}
      >
        {groups.length > 0 ? (
          groups.map((group, gi) => (
            <div
              key={gi}
              className={gi === groups.length - 1 ? "" : "border-b"}
              style={{ borderColor }}
            >
              {group.category && (
                <div
                  className={cn("px-2 py-1 font-bold", labelClass)}
                  style={{
                    backgroundColor: theme.accentColor + "20",
                    color: theme.primaryColor,
                  }}
                >
                  {group.category}
                </div>
              )}
              <div className={`px-2 py-1.5 ${theme.lineHeight}`}>
                {group.skills.map((s) => s.name).join(", ")}
              </div>
            </div>
          ))
        ) : (
          <div className="px-2 py-1.5">—</div>
        )}
      </div>
    );
  }

  if (skillStyle === "inline") {
    // Run-in label: one prose line per category, 3pt apart (PDF sp(3)).
    return (
      <div className="flex flex-col gap-1">
        {groups.map((group, gi) => (
          <div key={gi} className={theme.lineHeight}>
            {group.category && (
              <>
                <span
                  className={cn("font-bold", labelClass)}
                  style={{ color: theme.primaryColor }}
                >
                  {group.category}:
                </span>{" "}
              </>
            )}
            <SkillNames skills={group.skills} />
          </div>
        ))}
      </div>
    );
  }

  if (skillStyle === "grid" && !skillGridStacked(config, column)) {
    // Label | value row. The label takes the body leading too so its first
    // line shares the value's baseline. No category → value spans the row.
    return (
      <div className="flex flex-col gap-2">
        {groups.map((group, gi) => (
          <div key={gi} className={cn("flex", theme.lineHeight)}>
            {group.category && (
              <div
                className={cn("w-1/4 shrink-0 pr-2 font-bold", labelClass)}
                style={{ color: theme.primaryColor }}
              >
                {group.category}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <SkillNames skills={group.skills} />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (skillStyle === "columns") {
    const perRow = skillColumnsPerRow(config, column);
    return (
      <div className={cn("grid gap-x-4 gap-y-2", SKILL_COLUMNS_CLASS[perRow])}>
        {groups.map(stacked)}
      </div>
    );
  }

  // "list", and "grid" in a sidebar: stacked label above the list.
  return <div className="flex flex-col gap-2">{groups.map(stacked)}</div>;
}

const skills: DomSectionBuilder = ({
  resume,
  instance,
  theme,
  edit,
  config,
}) => {
  if (resume.skills.length === 0 && !edit.editable) return [];
  const serialized = serializeSkillsForEdit(resume.skills);
  const column = instance.column;
  const blockCount = skillBlockSlices(
    groupSkills(resume.skills),
    config,
    column
  ).length;

  // One paginator block per unit from `skillBlockSlices` (the PDF engine
  // returns one `wrap={false}` View per the same unit). The edit surface
  // must stay a SINGLE EditableText over the whole serialized string, so only
  // the first block renders the real editable field; later blocks render
  // display-only nodes for their own unit via the same `skillsGroupDisplay`
  // used by the first block's `renderDisplay`.
  return Array.from(
    { length: blockCount },
    (_, blockIndex): Block => ({
      sectionKey: "skills",
      node: (
        // No leading here: labels and chips use the natural line height like
        // the PDF; the prose skill styles set the body leading themselves.
        <div className={theme.metaSize}>
          {blockIndex === 0 ? (
            <EditableText
              value={serialized}
              onCommit={(v) => edit.updateSkills(parseSkillsFromEdit(v))}
              fieldType="textarea"
              placeholder="Languages: *TypeScript, JavaScript | Frameworks: React…"
              renderDisplay={(v) =>
                // Empty skills render nothing clickable; the profile canvas
                // shows an "Add skills" prompt instead (see emptyPlaceholders).
                !v && edit.emptyPlaceholders ? (
                  <span className="italic">+ Add skills</span>
                ) : (
                  skillsGroupDisplay(v, blockIndex, theme, config, column)
                )
              }
            />
          ) : (
            skillsGroupDisplay(serialized, blockIndex, theme, config, column)
          )}
        </div>
      ),
    })
  );
};

const education: DomSectionBuilder = ({
  resume,
  theme,
  edit,
  config,
  instance,
}) =>
  resume.education.map((edu, eduIndex): Block => {
    const entryStyle = config.entryStyle;
    const stackedHead = isStackedHead(config, instance.column);

    const institutionField = (
      <EditableText
        value={edu.institution}
        onCommit={(v) => edit.updateEducation(eduIndex, { institution: v })}
        placeholder="Institution"
      />
    );
    const gpaField = (edu.gpa || edit.editable) && (
      <>
        GPA:{" "}
        <EditableText
          value={edu.gpa || ""}
          onCommit={(v) => edit.updateEducation(eduIndex, { gpa: v })}
          placeholder="—"
        />
      </>
    );
    const descriptionField = (edu.description || edit.editable) && (
      <EditableText
        value={edu.description || ""}
        onCommit={(v) =>
          edit.updateEducation(eduIndex, { description: v || null })
        }
        fieldType="richtext"
        placeholder="Thesis, honours, coursework…"
      />
    );
    // Prose: body leading (rendering.md line-height rule).
    const descriptionBlock = descriptionField && (
      <div className={cn(theme.textSize, theme.lineHeight)}>
        {descriptionField}
      </div>
    );
    const degreeField = (
      <>
        <EditableText
          value={edu.degree}
          onCommit={(v) => edit.updateEducation(eduIndex, { degree: v })}
          placeholder="Degree"
        />
        {(edu.field || edit.editable) && (
          <>
            {" in "}
            <EditableText
              value={edu.field}
              onCommit={(v) => edit.updateEducation(eduIndex, { field: v })}
              placeholder="Field"
            />
          </>
        )}
      </>
    );
    const dates = (
      <EditableDateRange
        startDate={edu.startDate}
        endDate={edu.endDate}
        dateFormat={theme.dateFormat}
        onCommitStart={(v) => edit.updateEducation(eduIndex, { startDate: v })}
        onCommitEnd={(v) => edit.updateEducation(eduIndex, { endDate: v })}
      />
    );

    if (entryStyle === "compact" || entryStyle === "credits") {
      return {
        sectionKey: "education",
        itemIndex: eduIndex,
        node: (
          <div>
            <p className={`${theme.textSize}`}>
              <span
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {degreeField}
              </span>
              {" — "}
              <EditableText
                value={edu.institution}
                onCommit={(v) =>
                  edit.updateEducation(eduIndex, { institution: v })
                }
                placeholder="Institution"
              />
              <span style={{ color: theme.secondaryColor }}>
                {"  ·  "}
                {dates}
                {gpaField && (
                  <>
                    {"  ·  "}
                    {gpaField}
                  </>
                )}
              </span>
            </p>
            {descriptionBlock}
          </div>
        ),
      };
    }

    if (
      entryStyle === "timeline" ||
      entryStyle === "marker" ||
      entryStyle === "date-column"
    ) {
      return {
        sectionKey: "education",
        itemIndex: eduIndex,
        tight:
          entryStyle === "timeline" || entryStyle === "date-column"
            ? true
            : undefined,
        node:
          entryStyle === "timeline" ? (
            <div
              className="relative border-l-2 pb-2 pl-4"
              style={{ borderColor: theme.accentColor }}
            >
              <span
                className="absolute top-1.5 -left-[5px] h-2 w-2 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {degreeField}
              </h3>
              {metaWithDate({
                lead: institutionField,
                dates,
                theme,
                dateStyle: config.dateStyle,
              })}
              {gpaField && (
                <p
                  className={`${theme.metaSize}`}
                  style={{ color: theme.secondaryColor }}
                >
                  {gpaField}
                </p>
              )}
              {descriptionBlock}
            </div>
          ) : entryStyle === "date-column" ? (
            <div className="flex gap-3 pb-2">
              <div
                className={`w-24 shrink-0 text-right ${theme.metaSize}`}
                style={{ color: theme.accentColor }}
              >
                {dates}
              </div>
              <div
                className="flex-1 border-l pl-3"
                style={{ borderColor: theme.secondaryColor + "40" }}
              >
                <h3
                  className="font-semibold"
                  style={{ color: theme.accentColor }}
                >
                  {degreeField}
                </h3>
                <p
                  className={`${theme.metaSize}`}
                  style={{ color: theme.secondaryColor }}
                >
                  {institutionField}
                </p>
                {gpaField && (
                  <p
                    className={`${theme.metaSize}`}
                    style={{ color: theme.secondaryColor }}
                  >
                    {gpaField}
                  </p>
                )}
                {descriptionBlock}
              </div>
            </div>
          ) : (
            <div className="relative pl-5">
              <span
                className="absolute top-1.5 left-0 h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {degreeField}
              </h3>
              {metaWithDate({
                lead: institutionField,
                dates,
                theme,
                dateStyle: config.dateStyle,
              })}
              {gpaField && (
                <p
                  className={`${theme.metaSize}`}
                  style={{ color: theme.secondaryColor }}
                >
                  {gpaField}
                </p>
              )}
              {descriptionBlock}
            </div>
          ),
      };
    }

    if (entryStyle === "table" || entryStyle === "label-column") {
      const variant = entryStyle === "label-column" ? "label" : "boxed";
      return {
        sectionKey: "education",
        itemIndex: eduIndex,
        node: (
          <TableUnit
            variant={variant}
            theme={theme}
            head
            final
            title={tableTitle(
              theme,
              degreeField,
              (edu.institution || edit.editable) && institutionField
            )}
            dates={dates}
          >
            {gpaField || descriptionBlock ? (
              <>
                {gpaField && (
                  <p
                    className={theme.metaSize}
                    style={{ color: theme.secondaryColor }}
                  >
                    {gpaField}
                  </p>
                )}
                {descriptionBlock}
              </>
            ) : undefined}
          </TableUnit>
        ),
      };
    }

    return {
      sectionKey: "education",
      itemIndex: eduIndex,
      node: (
        <div>
          <div
            className={cn(
              "flex items-start justify-between",
              stackedHead ? "flex-col" : "gap-4"
            )}
          >
            <div>
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {degreeField}
              </h3>
              <p
                className={`${theme.metaSize}`}
                style={{ color: theme.secondaryColor }}
              >
                {institutionField}
              </p>
            </div>
            {dateNode({
              dates,
              theme,
              dateStyle: config.dateStyle,
              textSize: theme.metaSize,
            })}
          </div>
          {gpaField && (
            <p
              className={`${theme.metaSize}`}
              style={{ color: theme.secondaryColor }}
            >
              {gpaField}
            </p>
          )}
          {descriptionBlock}
        </div>
      ),
    };
  });

const certifications: DomSectionBuilder = ({ resume, theme, edit }) =>
  resume.certifications.map(
    (cert, certIndex): Block => ({
      sectionKey: "certifications",
      itemIndex: certIndex,
      node: (
        <div>
          <h3 className="font-semibold" style={{ color: theme.accentColor }}>
            <EditableText
              value={cert.name}
              onCommit={(v) => edit.updateCertification(certIndex, { name: v })}
              placeholder="Certification"
            />
          </h3>
          <p
            className={`${theme.metaSize}`}
            style={{ color: theme.secondaryColor }}
          >
            <EditableText
              value={cert.issuer}
              onCommit={(v) =>
                edit.updateCertification(certIndex, { issuer: v })
              }
              placeholder="Issuer"
            />
            {" • "}
            <EditableText
              value={cert.date}
              onCommit={(v) => edit.updateCertification(certIndex, { date: v })}
              placeholder="Date"
            />
            {(cert.url || edit.editable) && (
              <>
                {" "}
                <EditableLink
                  href={cert.url ?? ""}
                  onCommit={(v) =>
                    edit.updateCertification(certIndex, { url: v })
                  }
                  placeholder="https://…"
                  className="ml-1 wrap-anywhere hover:underline"
                  style={{ color: theme.secondaryColor }}
                >
                  {urlLabel(cert.url ?? "")}
                </EditableLink>
              </>
            )}
          </p>
        </div>
      ),
    })
  );

const publications: DomSectionBuilder = ({ resume, theme, edit }) =>
  (resume.publications ?? []).map(
    (pub, pubIndex): Block => ({
      sectionKey: "publications",
      itemIndex: pubIndex,
      node: (
        <div>
          <h3 className="font-semibold" style={{ color: theme.accentColor }}>
            <EditableText
              value={pub.title}
              onCommit={(v) => edit.updatePublication(pubIndex, { title: v })}
              placeholder="Publication title"
            />
          </h3>
          <p className={`${theme.textSize} ${theme.lineHeight}`}>
            <EditableText
              value={pub.authors.join(", ")}
              onCommit={(v) =>
                edit.updatePublication(pubIndex, {
                  authors: v
                    .split(",")
                    .map((a) => a.trim())
                    .filter(Boolean),
                })
              }
              placeholder="Authors"
            />
          </p>
          <p
            className={`${theme.metaSize}`}
            style={{ color: theme.secondaryColor }}
          >
            <EditableText
              value={pub.venue}
              onCommit={(v) => edit.updatePublication(pubIndex, { venue: v })}
              placeholder="Venue"
            />
            {" • "}
            <EditableText
              value={pub.date}
              onCommit={(v) => edit.updatePublication(pubIndex, { date: v })}
              placeholder="Date"
            />
            {(pub.doi || edit.editable) && (
              <>
                {" • DOI: "}
                <EditableText
                  value={pub.doi ?? ""}
                  onCommit={(v) => edit.updatePublication(pubIndex, { doi: v })}
                  placeholder="DOI"
                />
              </>
            )}
            {(pub.url || edit.editable) && (
              <>
                {" "}
                <EditableLink
                  href={pub.url ?? ""}
                  onCommit={(v) => edit.updatePublication(pubIndex, { url: v })}
                  placeholder="https://…"
                  className="ml-1 wrap-anywhere hover:underline"
                  style={{ color: theme.secondaryColor }}
                >
                  {urlLabel(pub.url ?? "")}
                </EditableLink>
              </>
            )}
          </p>
        </div>
      ),
    })
  );

const languages: DomSectionBuilder = ({ resume, theme, edit, config }) => {
  if ((resume.languages ?? []).length === 0 && !edit.editable) return [];
  const dotsStyle = config.languageStyle === "dots";
  return [
    {
      sectionKey: "languages",
      node: (
        <div
          className={cn(
            `${theme.textSize} ${theme.lineHeight}`,
            dotsStyle
              ? "flex flex-col gap-y-1"
              : "flex flex-wrap gap-x-4 gap-y-1"
          )}
        >
          {(resume.languages ?? []).map((l, idx) => {
            const level = dotsStyle ? parseLanguageLevel(l.proficiency) : null;
            // Unparseable proficiency renders exactly like the "text" style.
            if (level === null) {
              return (
                <Fragment key={idx}>
                  {!dotsStyle && idx > 0 && (
                    <span aria-hidden className="opacity-60">
                      •
                    </span>
                  )}
                  <LanguageField
                    language={l}
                    onUpdate={(patch) => edit.updateLanguage(idx, patch)}
                    onRemove={() => edit.removeLanguage(idx)}
                  />
                </Fragment>
              );
            }
            return (
              <span key={idx} className="group/lang flex items-center gap-2">
                <EditableText
                  value={l.name}
                  onCommit={(v) => edit.updateLanguage(idx, { name: v })}
                  placeholder="Language"
                />
                <span className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span
                      key={n}
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor:
                          n <= level
                            ? theme.accentColor
                            : theme.accentColor + "30",
                      }}
                    />
                  ))}
                </span>
                <span
                  className={theme.metaSize}
                  style={{ color: theme.secondaryColor }}
                >
                  <EditableText
                    value={l.proficiency}
                    onCommit={(v) =>
                      edit.updateLanguage(idx, { proficiency: v })
                    }
                    placeholder="Level"
                  />
                </span>
                {edit.editable && (
                  <button
                    type="button"
                    onClick={() => edit.removeLanguage(idx)}
                    title="Remove"
                    className="text-agent-on-surface-variant leading-none opacity-0 transition-opacity group-hover/lang:opacity-40 hover:text-red-500 hover:!opacity-100"
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
          {edit.editable && (
            <button
              onClick={edit.addLanguage}
              className="text-agent-primary hover:text-agent-primary/70 text-xs opacity-60 hover:opacity-100"
            >
              + Add
            </button>
          )}
        </div>
      ),
    },
  ];
};

const hobbies: DomSectionBuilder = ({ resume, theme, edit }) => {
  const list = resume.hobbies ?? [];
  if (list.length === 0 && !edit.editable) return [];
  return [
    {
      sectionKey: "hobbies",
      node: (
        <div className={`${theme.textSize} ${theme.lineHeight}`}>
          <EditableText
            value={list.join(", ")}
            onCommit={(v) =>
              edit.updateHobbies(
                v
                  .split(",")
                  .map((h) => h.trim())
                  .filter(Boolean)
              )
            }
            placeholder="Reading, hiking, chess…"
          />
        </div>
      ),
    },
  ];
};

const volunteer: DomSectionBuilder = ({
  resume,
  theme,
  edit,
  config,
  instance,
}) =>
  (resume.volunteer ?? []).map((v, volIndex): Block => {
    const entryStyle = config.entryStyle;
    const stackedHead = isStackedHead(config, instance.column);
    const dates = (
      <EditableDateRange
        startDate={v.startDate}
        endDate={v.endDate}
        dateFormat={theme.dateFormat}
        onCommitStart={(val) =>
          edit.updateVolunteer(volIndex, { startDate: val })
        }
        onCommitEnd={(val) => edit.updateVolunteer(volIndex, { endDate: val })}
      />
    );
    const roleField = (
      <EditableText
        value={v.role}
        onCommit={(val) => edit.updateVolunteer(volIndex, { role: val })}
        placeholder="Role"
      />
    );
    const organizationField = (
      <EditableText
        value={v.organization}
        onCommit={(val) =>
          edit.updateVolunteer(volIndex, { organization: val })
        }
        placeholder="Organization"
      />
    );
    const descriptionField = (v.description || edit.editable) && (
      <EditableText
        value={v.description}
        onCommit={(val) => edit.updateVolunteer(volIndex, { description: val })}
        fieldType="richtext"
        placeholder="Describe your volunteer work…"
      />
    );

    if (entryStyle === "credits") {
      return {
        sectionKey: "volunteer",
        itemIndex: volIndex,
        node: creditsRow({
          theme,
          year: creditsYear(v.startDate, v.endDate),
          title: roleField,
          venue: organizationField,
          trailing: (
            <>
              {edit.editable && <> {dates}</>}
              {descriptionField && <> {descriptionField}</>}
            </>
          ),
          hasTrailing: edit.editable || !!v.description,
        }),
      };
    }

    if (entryStyle === "compact") {
      return {
        sectionKey: "volunteer",
        itemIndex: volIndex,
        node: (
          <div>
            <p className={`${theme.textSize}`}>
              <span
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {roleField}
              </span>
              {" — "}
              {organizationField}
              <span style={{ color: theme.secondaryColor }}>
                {"  ·  "}
                {dates}
              </span>
            </p>
            {descriptionField && (
              <div className={`${theme.textSize} ${theme.lineHeight}`}>
                {descriptionField}
              </div>
            )}
          </div>
        ),
      };
    }

    if (
      entryStyle === "timeline" ||
      entryStyle === "marker" ||
      entryStyle === "date-column"
    ) {
      return {
        sectionKey: "volunteer",
        itemIndex: volIndex,
        tight:
          entryStyle === "timeline" || entryStyle === "date-column"
            ? true
            : undefined,
        node:
          entryStyle === "timeline" ? (
            <div
              className="relative border-l-2 pb-2 pl-4"
              style={{ borderColor: theme.accentColor }}
            >
              <span
                className="absolute top-1.5 -left-[5px] h-2 w-2 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {roleField}
              </h3>
              {metaWithDate({
                lead: organizationField,
                dates,
                theme,
                dateStyle: config.dateStyle,
              })}
              {descriptionField && (
                <div className={`${theme.textSize} ${theme.lineHeight} mt-0.5`}>
                  {descriptionField}
                </div>
              )}
            </div>
          ) : entryStyle === "date-column" ? (
            <div className="flex gap-3 pb-2">
              <div
                className={`w-24 shrink-0 text-right ${theme.metaSize}`}
                style={{ color: theme.accentColor }}
              >
                {dates}
              </div>
              <div
                className="flex-1 border-l pl-3"
                style={{ borderColor: theme.secondaryColor + "40" }}
              >
                <h3
                  className="font-semibold"
                  style={{ color: theme.accentColor }}
                >
                  {roleField}
                </h3>
                <p
                  className={`${theme.metaSize}`}
                  style={{ color: theme.secondaryColor }}
                >
                  {organizationField}
                </p>
                {descriptionField && (
                  <div
                    className={`${theme.textSize} ${theme.lineHeight} mt-0.5`}
                  >
                    {descriptionField}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="relative pl-5">
              <span
                className="absolute top-1.5 left-0 h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {roleField}
              </h3>
              {metaWithDate({
                lead: organizationField,
                dates,
                theme,
                dateStyle: config.dateStyle,
              })}
              {descriptionField && (
                <div className={`${theme.textSize} ${theme.lineHeight} mt-0.5`}>
                  {descriptionField}
                </div>
              )}
            </div>
          ),
      };
    }

    if (entryStyle === "table" || entryStyle === "label-column") {
      const variant = entryStyle === "label-column" ? "label" : "boxed";
      return {
        sectionKey: "volunteer",
        itemIndex: volIndex,
        node: (
          <TableUnit
            variant={variant}
            theme={theme}
            head
            final
            title={tableTitle(
              theme,
              roleField,
              (v.organization || edit.editable) && organizationField
            )}
            dates={dates}
          >
            {descriptionField ? (
              <div className={`${theme.textSize} ${theme.lineHeight}`}>
                {descriptionField}
              </div>
            ) : undefined}
          </TableUnit>
        ),
      };
    }

    return {
      sectionKey: "volunteer",
      itemIndex: volIndex,
      node: (
        <div>
          <div
            className={cn(
              "flex items-start justify-between",
              stackedHead ? "flex-col" : "gap-4"
            )}
          >
            <div>
              <h3
                className="font-semibold"
                style={{ color: theme.accentColor }}
              >
                {roleField}
              </h3>
              <p
                className={`${theme.metaSize}`}
                style={{ color: theme.secondaryColor }}
              >
                {organizationField}
              </p>
            </div>
            {dateNode({
              dates,
              theme,
              dateStyle: config.dateStyle,
              textSize: theme.metaSize,
            })}
          </div>
          {descriptionField && (
            <div className={`${theme.textSize} ${theme.lineHeight}`}>
              {descriptionField}
            </div>
          )}
        </div>
      ),
    };
  });

const awards: DomSectionBuilder = ({ resume, theme, edit }) =>
  (resume.awards ?? []).map(
    (award, awardIndex): Block => ({
      sectionKey: "awards",
      itemIndex: awardIndex,
      node: (
        <div>
          <h3 className="font-semibold" style={{ color: theme.accentColor }}>
            <EditableText
              value={award.title}
              onCommit={(v) => edit.updateAward(awardIndex, { title: v })}
              placeholder="Award title"
            />
          </h3>
          <p
            className={`${theme.metaSize}`}
            style={{ color: theme.secondaryColor }}
          >
            <EditableText
              value={award.issuer}
              onCommit={(v) => edit.updateAward(awardIndex, { issuer: v })}
              placeholder="Issuer"
            />
            {" • "}
            <EditableText
              value={award.date}
              onCommit={(v) => edit.updateAward(awardIndex, { date: v })}
              placeholder="Date"
            />
          </p>
          {(award.description || edit.editable) && (
            <div className={`${theme.textSize} ${theme.lineHeight}`}>
              <EditableText
                value={award.description ?? ""}
                onCommit={(v) =>
                  edit.updateAward(awardIndex, { description: v })
                }
                fieldType="richtext"
                placeholder="Describe the award…"
              />
            </div>
          )}
        </div>
      ),
    })
  );

// ponytail: custom sections render bullets/text only (matches
// CustomSectionSchema.type in src/types/resume.ts). Add a richer renderer
// when a user actually needs dated/timeline entries.
const custom: DomSectionBuilder = ({ resume, instance, theme, config }) => {
  const section = (resume.sectionLayout?.custom ?? []).find(
    (c) => c.id === instance.id
  );
  // An empty custom section renders nothing at all — no block means no
  // heading either (the heading is emitted off the first block).
  const items = (section?.items ?? []).filter((item) => item.trim() !== "");
  if (!section || items.length === 0) return [];
  return [
    {
      sectionKey: instance.id,
      node:
        section.type === "text" ? (
          <p className={`${theme.textSize} ${theme.lineHeight}`}>
            {items.join(" ")}
          </p>
        ) : (
          <ul
            className={`${theme.textSize} ${theme.lineHeight} list-none space-y-[2.667px]`}
          >
            {items.map((item, i) => (
              <li key={i} className="flex">
                <span
                  className="w-[13.333px] shrink-0"
                  style={{ color: theme.accentColor }}
                >
                  {bulletGlyph(config.bulletStyle)}
                </span>
                <span className="min-w-0 flex-1">{item}</span>
              </li>
            ))}
          </ul>
        ),
    },
  ];
};

// ── TXT builders ────────────────────────────────────────────────────────────
// Plain-text equivalent of each dom() builder. Shares buildSections() with
// the DOM/PDF engines, so order/hidden/custom apply identically here —
// fixes the old txtExport.ts silently dropping publications/languages/
// volunteer/awards (it had its own hardcoded, incomplete section list).

const plain = (text: string): string =>
  isHtml(text) ? htmlToPlainText(text) : text;

const txtSummary: TxtSectionBuilder = ({ resume }) =>
  resume.summary ? `Summary:\n${resume.summary}\n` : "";

const txtExperience: TxtSectionBuilder = ({ resume }) => {
  if (resume.experience.length === 0) return "";
  const body = resume.experience
    .map((exp) => {
      const achievements = exp.achievements.map((a) => `  - ${a}`).join("\n");
      return `${exp.role} at ${exp.company}\n${formatDateRange(exp.startDate, exp.endDate)}\n${plain(exp.description)}${achievements ? `\n${achievements}` : ""}`;
    })
    .join("\n\n");
  return `Experience:\n${body}\n`;
};

const txtProjects: TxtSectionBuilder = ({ resume }) => {
  if (resume.projects.length === 0) return "";
  const body = resume.projects
    .map(
      (p) =>
        `${p.name}\n${plain(p.description)}${p.technologies.length ? `\nTechnologies: ${p.technologies.join(", ")}` : ""}`
    )
    .join("\n\n");
  return `Projects:\n${body}\n`;
};

const txtSkills: TxtSectionBuilder = ({ resume }) => {
  if (resume.skills.length === 0) return "";
  const body = groupSkills(resume.skills)
    .map((group) => {
      const list = group.skills.map((s) => s.name).join(", ");
      return group.category ? `${group.category}: ${list}` : list;
    })
    .join("\n");
  return `Skills:\n${body}\n`;
};

const txtEducation: TxtSectionBuilder = ({ resume }) => {
  if (resume.education.length === 0) return "";
  const body = resume.education
    .map(
      (edu) =>
        `${edu.degree} in ${edu.field}, ${edu.institution}, ${formatDateRange(edu.startDate, edu.endDate)}${edu.description ? `\n${plain(edu.description)}` : ""}`
    )
    .join("\n");
  return `Education:\n${body}\n`;
};

const txtCertifications: TxtSectionBuilder = ({ resume }) => {
  if (resume.certifications.length === 0) return "";
  const body = resume.certifications
    .map((c) => `${c.name}, ${c.issuer}, ${c.date}`)
    .join("\n");
  return `Certifications:\n${body}\n`;
};

const txtPublications: TxtSectionBuilder = ({ resume }) => {
  const pubs = resume.publications ?? [];
  if (pubs.length === 0) return "";
  const body = pubs
    .map((p) => `${p.title} — ${p.authors.join(", ")} (${p.venue}, ${p.date})`)
    .join("\n");
  return `Publications:\n${body}\n`;
};

const txtLanguages: TxtSectionBuilder = ({ resume }) => {
  const langs = resume.languages ?? [];
  if (langs.length === 0) return "";
  const items = langs.map((l) => {
    const label = languageLevelLabel(l.proficiency);
    return label ? `${l.name} (${label})` : l.name;
  });
  return `Languages:\n${items.join(" • ")}\n`;
};

const txtVolunteer: TxtSectionBuilder = ({ resume }) => {
  const vols = resume.volunteer ?? [];
  if (vols.length === 0) return "";
  const body = vols
    .map(
      (v) =>
        `${v.role} at ${v.organization}, ${formatDateRange(v.startDate, v.endDate)}\n${v.description}`
    )
    .join("\n\n");
  return `Volunteer:\n${body}\n`;
};

const txtAwards: TxtSectionBuilder = ({ resume }) => {
  const awardList = resume.awards ?? [];
  if (awardList.length === 0) return "";
  const body = awardList
    .map(
      (a) =>
        `${a.title}, ${a.issuer}, ${a.date}${a.description ? `\n${a.description}` : ""}`
    )
    .join("\n");
  return `Awards:\n${body}\n`;
};

const txtHobbies: TxtSectionBuilder = ({ resume }) => {
  const list = resume.hobbies ?? [];
  if (list.length === 0) return "";
  return `Hobbies & Interests:\n${list.join(", ")}\n`;
};

const txtCustom: TxtSectionBuilder = ({ resume, instance }) => {
  const section = (resume.sectionLayout?.custom ?? []).find(
    (c) => c.id === instance.id
  );
  if (!section || section.items.length === 0) return "";
  return `${instance.title}:\n${section.items.join(section.type === "text" ? " " : "\n")}\n`;
};

/**
 * `entryStyle: "credits"` two-up: when `creditsTwoUp` says the list is short
 * enough, rows flow in 2 columns. Each pair of rows is one paginator block
 * (its `itemIndex` is the first row's), so pagination still works row by row.
 * Mirror: `renderCreditsRows` in pdf/sections.tsx.
 */
function withCreditsTwoUp(
  builder: DomSectionBuilder,
  creditsItems: (resume: ResumeJSON) => Parameters<typeof creditsTwoUp>[0]
): DomSectionBuilder {
  return (args) => {
    const blocks = builder(args);
    if (
      args.config.entryStyle !== "credits" ||
      !creditsTwoUp(creditsItems(args.resume))
    ) {
      return blocks;
    }
    const paired: Block[] = [];
    for (let i = 0; i < blocks.length; i += 2) {
      const first = blocks[i];
      const second = blocks[i + 1];
      paired.push({
        ...first,
        pair: {
          first: first.node,
          second: second?.node,
          secondIndex: second?.itemIndex,
        },
        node: (
          <div className="grid grid-cols-2 gap-x-4">
            <div className="min-w-0">{first.node}</div>
            {second && <div className="min-w-0">{second.node}</div>}
          </div>
        ),
      });
    }
    return paired;
  };
}

export const SECTION_REGISTRY: Record<string, SectionRegistryEntry> = {
  summary: { dom: summary, txt: txtSummary },
  experience: { dom: experience, txt: txtExperience },
  projects: {
    dom: withCreditsTwoUp(projects, (resume) =>
      resume.projects.map((p) => ({
        title: p.name,
        venue: p.technologies.join(", "),
        link: urlLabel(p.url ?? ""),
      }))
    ),
    txt: txtProjects,
  },
  skills: { dom: skills, txt: txtSkills },
  education: { dom: education, txt: txtEducation },
  certifications: { dom: certifications, txt: txtCertifications },
  publications: { dom: publications, txt: txtPublications },
  languages: { dom: languages, txt: txtLanguages },
  volunteer: {
    dom: withCreditsTwoUp(volunteer, (resume) =>
      (resume.volunteer ?? []).map((v) => ({
        title: v.role,
        venue: v.organization,
      }))
    ),
    txt: txtVolunteer,
  },
  awards: { dom: awards, txt: txtAwards },
  hobbies: { dom: hobbies, txt: txtHobbies },
  custom: { dom: custom, txt: txtCustom },
};
