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
import type { ResumeRules } from "@/types/resumeRules";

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
  skipped: string[] = [],
  rules?: ResumeRules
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

  let tailored = result.resume;
  if (rules) {
    // Same mutator, second pass: rules see the result of the patch.
    const ruled = applyResumeOps(
      tailored,
      ruleOps(resume, tailored, rules, skipped)
    );
    skipped.push(...ruled.rejected.map(({ op }) => op.path));
    tailored = ruled.resume;
  }
  if (skipped.length > 0)
    logger.warn("Skipped invalid tailoring changes", { skipped });

  return tailored;
}

// Dotted abbreviations that don't end a sentence (German and English).
const ABBREVIATIONS = new Set(
  "bzw ca etc dr prof usw vgl ggf inkl evtl max min nr sog bspw zzgl mr mrs ms st vs approx".split(
    " "
  )
);

/**
 * Plain-text sentences of a summary (tags stripped). Does not split after
 * single letters ("z. B.", "u. a."), "e.g."/"i.e.", listed abbreviations or
 * before a lowercase word; "2.4M" has no space after the dot so never splits.
 * ponytail: heuristic, an abbreviation missing from the list splits early.
 */
export function splitSentences(html: string): string[] {
  const text = html
    .replace(/<\/(?:p|li|div)>|<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/[.!?]+(?= )/g)) {
    const word = (
      text.slice(0, m.index).match(/[\p{L}.]+$/u)?.[0] ?? ""
    ).toLowerCase();
    const next = text[m.index + m[0].length + 1] ?? "";
    const abbreviation =
      m[0] === "." &&
      (word.length === 1 ||
        ABBREVIATIONS.has(word) ||
        /^\p{L}(\.\p{L})+$/u.test(word));
    if (abbreviation || next !== next.toUpperCase()) continue;
    sentences.push(text.slice(start, m.index + m[0].length));
    start = m.index + m[0].length + 1;
  }
  if (start < text.length) sentences.push(text.slice(start));
  return sentences;
}

/** Ops that bring `current` (the patched resume) in line with `rules`. */
function ruleOps(
  base: ResumeJSON,
  current: ResumeJSON,
  rules: ResumeRules,
  skipped: string[]
): ResumeOp[] {
  const ops: ResumeOp[] = [];
  const replace = (path: string, value: unknown) =>
    ops.push({ op: "replace", path, value });

  if (rules.lockSummary && current.summary !== base.summary) {
    const was = splitSentences(base.summary);
    const now = splitSentences(current.summary);
    const changed =
      was.length !== now.length ||
      was.slice(0, -1).some((sentence, i) => sentence !== now[i]);
    if (changed) {
      replace("/summary", base.summary);
      skipped.push("/summary (locked: only the last sentence may change)");
    }
  }

  const dropped = new Set(rules.dropSections);
  for (const section of dropped) {
    if (current[section]?.length) {
      replace(`/${section}`, []);
      skipped.push(`/${section} (emptied: rule dropSections)`);
    }
  }

  if (
    rules.maxProjects !== undefined &&
    !dropped.has("projects") &&
    current.projects.length > rules.maxProjects
  ) {
    const rank = (name: string) => {
      const key = name.trim().toLowerCase();
      const names = (list?: string[]) =>
        (list ?? []).map((n) => n.trim().toLowerCase());
      const preferred = names(rules.preferProjects).indexOf(key);
      if (preferred >= 0) return preferred - 1e6;
      return names(rules.avoidProjects).includes(key) ? 1e6 : 0;
    };
    // Stable sort: ties keep the order the result has.
    const kept = [...current.projects]
      .sort((a, b) => rank(a.name) - rank(b.name))
      .slice(0, rules.maxProjects);
    replace("/projects", kept);
    skipped.push(
      `/projects (kept ${kept.length} of ${current.projects.length}: rule maxProjects)`
    );
  }

  if (rules.maxSkills !== undefined || rules.maxSkillGroups !== undefined) {
    // Primary skills first, so trimming from the end drops secondary ones.
    const ordered = [
      ...current.skills.filter((s) => s.tier === "primary"),
      ...current.skills.filter((s) => s.tier !== "primary"),
    ];
    const groups: string[] = [];
    const kept = new Set(
      ordered
        .filter((s) => {
          const group = s.category ?? "";
          if (!groups.includes(group)) groups.push(group);
          return groups.indexOf(group) < (rules.maxSkillGroups ?? Infinity);
        })
        .slice(0, rules.maxSkills)
    );
    if (kept.size < current.skills.length) {
      replace(
        "/skills",
        current.skills.filter((s) => kept.has(s))
      );
      skipped.push(
        `/skills (kept ${kept.size} of ${current.skills.length}: rule maxSkills/maxSkillGroups)`
      );
    }
  }

  const omitted = (rules.omitHeaderFields ?? []).filter(
    (field) => current.header[field] !== null
  );
  for (const field of omitted) replace(`/header/${field}`, null);
  if (omitted.length > 0)
    skipped.push(
      `/header (omitted ${omitted.join(", ")}: rule omitHeaderFields)`
    );

  if (rules.maxBulletChars !== undefined) {
    current.experience.forEach((role, i) =>
      role.achievements.forEach((bullet, j) => {
        if (bullet.length > rules.maxBulletChars!)
          skipped.push(
            `/experience/${i}/achievements/${j} (${bullet.length} chars, rule is ${rules.maxBulletChars})`
          );
      })
    );
  }

  return ops;
}
