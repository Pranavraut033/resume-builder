/**
 * Tailoring as a set of changes. The model returns only what it edits or
 * drops, indexed against the base resume, and this turns that into ops for
 * `applyResumeOps` (the one resume mutator). Everything the patch can't name
 * (dates, employers, titles, contact details, photo, layout) is carried over
 * untouched by construction rather than by asking the model not to change it.
 */
import { z } from "zod";

import { createLogger } from "@/lib/logger";
import { ResumeSchema, SkillSchema } from "@/types/resume";

import { applyResumeOps } from "./editor";

import type { ResumeOp } from "./editor";
import type { ResumeJSON } from "@/types/resume";

const logger = createLogger("tailorPatch");

const indices = z.array(z.number().int());

export const TailorPatchSchema = z.object({
  headline: z.string().nullable().describe("New headline, null to keep"),
  summary: z.string().nullable().describe("New summary, null to keep"),
  experience: z
    .array(
      z.object({
        index: z.number().int().describe("N from experience[N]"),
        description: z
          .string()
          .nullable()
          .describe("New role description, null to keep"),
        achievements: z
          .array(z.string())
          .nullable()
          .describe(
            "The role's complete bullet list in its new order, null to keep"
          ),
      })
    )
    .describe("Only the roles you change"),
  skills: z
    .array(SkillSchema)
    .nullable()
    .describe("The complete new skills list, null to keep"),
  projects: z
    .array(
      z.object({
        index: z.number().int().describe("N from projects[N]"),
        description: z.string(),
      })
    )
    .describe("Only the projects you change"),
  drop: z
    .object({
      experience: indices,
      projects: indices,
      certifications: indices,
      education: indices,
      hobbies: indices,
    })
    .describe("Indices of entries to leave out"),
});

export type TailorPatch = z.infer<typeof TailorPatchSchema>;

/**
 * The resume as the tailoring and fact-check prompts see it. Entries carry
 * the same indices as `resumePathLines`, at a fraction of the tokens. Not
 * sanitized here: callers interpolating it into a fence must do that.
 */
export function resumeToIndexedText(resume: ResumeJSON): string {
  const dates = (start?: string | null, end?: string | null) =>
    start || end ? ` (${start || "?"} to ${end || "Present"})` : "";
  const section = (name: string, entries: string[] | undefined) =>
    entries?.length
      ? entries.map((entry, i) => `${name}[${i}] ${entry}`).join("\n")
      : "";

  return [
    `headline: ${resume.header.headline || "(none)"}`,
    resume.header.location && `location: ${resume.header.location}`,
    resume.header.workAuthorization &&
      `work authorization: ${resume.header.workAuthorization}`,
    `summary: ${resume.summary || "(none)"}`,
    section(
      "experience",
      resume.experience.map((e) =>
        [
          `${e.role} @ ${e.company}${dates(e.startDate, e.endDate)}`,
          `  description: ${e.description || "(none)"}`,
          ...e.achievements.map((a) => `  - ${a}`),
        ].join("\n")
      )
    ),
    section(
      "projects",
      resume.projects.map(
        (p) =>
          `${p.name}${dates(p.startDate, p.endDate)}${p.technologies.length ? ` [${p.technologies.join(", ")}]` : ""}: ${p.description}`
      )
    ),
    resume.skills.length
      ? `skills (name | category | tier): ${resume.skills
          .map((s) =>
            [s.name, s.category, s.tier]
              .map((part) => part ?? "-")
              .join(" | ")
              .replace(/( \| -)+$/, "")
          )
          .join("; ")}`
      : "",
    section(
      "education",
      resume.education.map(
        (e) =>
          `${e.degree} in ${e.field}, ${e.institution}${dates(e.startDate, e.endDate)}${e.gpa ? `, grade ${e.gpa}` : ""}${e.description ? `: ${e.description}` : ""}`
      )
    ),
    section(
      "certifications",
      resume.certifications.map((c) => `${c.name}, ${c.issuer} (${c.date})`)
    ),
    section(
      "publications",
      resume.publications?.map((p) => `${p.title}, ${p.venue} (${p.date})`)
    ),
    section(
      "languages",
      resume.languages?.map((l) => `${l.name}: ${l.proficiency}`)
    ),
    section(
      "volunteer",
      resume.volunteer?.map(
        (v) =>
          `${v.role} @ ${v.organization}${dates(v.startDate, v.endDate)}: ${v.description}`
      )
    ),
    section(
      "awards",
      resume.awards?.map(
        (a) =>
          `${a.title}, ${a.issuer} (${a.date})${a.description ? `: ${a.description}` : ""}`
      )
    ),
    section("hobbies", resume.hobbies ?? undefined),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Current role first, then latest end and start year. Entries are usually stored newest first, so ties keep the earlier one. */
function mostRecentRole(resume: ResumeJSON): number {
  const year = (value: string | null | undefined, fallback: number) =>
    Number(value?.match(/\d{4}/)?.[0] ?? fallback);
  const rank = (i: number) => {
    const { startDate, endDate } = resume.experience[i];
    return year(endDate, 9999) * 10000 + year(startDate, 0);
  };
  return resume.experience.reduce(
    (best, _role, i) => (rank(i) > rank(best) ? i : best),
    0
  );
}

/**
 * Apply `patch` to `base`. Never loses content the model had no right to
 * remove: a bad index, an emptied field, dropping the most recent role or
 * dropping a whole section is skipped and logged, and the rest still applies.
 * Pass `skipped` to collect what was left out.
 */
export function applyTailorPatch(
  base: ResumeJSON,
  patch: TailorPatch,
  skipped: string[] = []
): ResumeJSON {
  // Also strips non-schema keys: profile rows carry a `label`, which would
  // make applyResumeOps reject every op.
  const parsed = ResumeSchema.safeParse(base);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    throw new Error(
      `The base resume has invalid data at ${path.join(".")} (${message}). Fix that field in the profile and try again.`
    );
  }
  const resume = parsed.data;

  const replacements: ResumeOp[] = [];
  const replace = (path: string, value: unknown) =>
    replacements.push({ op: "replace", path, value });

  const replaceText = (path: string, value: string | null, current: string) => {
    if (value === null || value === current) return;
    // Clearing text, or filling a description the candidate left blank, is
    // never a tailoring edit.
    if (!value.trim() || !current.trim()) skipped.push(path);
    else replace(path, value);
  };

  if (patch.headline?.trim()) replace("/header/headline", patch.headline);
  replaceText("/summary", patch.summary, resume.summary);

  for (const { index, description, achievements } of patch.experience) {
    const role = resume.experience[index];
    if (!role) {
      skipped.push(`/experience/${index}`);
      continue;
    }
    replaceText(
      `/experience/${index}/description`,
      description,
      role.description
    );
    if (achievements === null) continue;
    if (achievements.length === 0 || role.achievements.length === 0) {
      if (role.achievements.length !== achievements.length)
        skipped.push(`/experience/${index}/achievements`);
    } else {
      replace(`/experience/${index}/achievements`, achievements);
    }
  }

  for (const { index, description } of patch.projects) {
    const project = resume.projects[index];
    if (project) {
      replaceText(
        `/projects/${index}/description`,
        description,
        project.description
      );
    } else {
      skipped.push(`/projects/${index}`);
    }
  }

  if (patch.skills?.length) replace("/skills", patch.skills);

  const keepRole = mostRecentRole(resume);
  const removals = (
    [
      "experience",
      "projects",
      "certifications",
      "education",
      "hobbies",
    ] as const
  ).flatMap((section): ResumeOp[] => {
    const entries = resume[section] ?? [];
    const valid = [...new Set(patch.drop[section])].filter((i) => {
      const ok = i in entries && !(section === "experience" && i === keepRole);
      if (!ok) skipped.push(`drop ${section}[${i}]`);
      return ok;
    });
    // Dropping every hobby is allowed.
    if (
      section !== "hobbies" &&
      valid.length > 0 &&
      valid.length === entries.length
    ) {
      skipped.push(`drop all ${section}`);
      return [];
    }
    // Highest index first, so earlier removals don't shift later ones.
    return valid
      .sort((a, b) => b - a)
      .map((i) => ({ op: "remove", path: `/${section}/${i}` }));
  });

  const result = applyResumeOps(resume, [...replacements, ...removals]);
  skipped.push(...result.rejected.map(({ op }) => op.path));
  if (skipped.length > 0)
    logger.warn("Skipped invalid tailoring changes", { skipped });

  return result.resume;
}
