/**
 * Per-profile tailoring rules, stored as JSON in `Profile.rulesJson`. Code
 * enforces them on every tailoring path (`applyTailorPatch`); the model is
 * only told about them, never trusted to follow them.
 */
import { z } from "zod";

export const HEADER_FIELDS = [
  "phone",
  "location",
  "linkedin",
  "github",
  "website",
  "workAuthorization",
  "nationality",
  "dateOfBirth",
  "photoDataUrl",
] as const;

export const DROPPABLE_SECTIONS = [
  "projects",
  "certifications",
  "publications",
  "languages",
  "volunteer",
  "awards",
  "hobbies",
] as const;

export const ResumeRulesSchema = z.object({
  maxPages: z.number().int().min(1).max(3).optional(),
  maxProjects: z.number().int().min(0).max(10).optional(),
  maxBulletChars: z.number().int().min(60).max(400).optional(),
  maxSkillGroups: z.number().int().min(1).max(12).optional(),
  maxSkills: z.number().int().min(1).max(60).optional(),
  omitHeaderFields: z.array(z.enum(HEADER_FIELDS)).optional(),
  dropSections: z.array(z.enum(DROPPABLE_SECTIONS)).optional(),
  lockSummary: z.boolean().optional(),
  preferProjects: z.array(z.string()).optional(),
  avoidProjects: z.array(z.string()).optional(),
});

export type ResumeRules = z.infer<typeof ResumeRulesSchema>;

/** Applied under whatever the user stored, so every profile has a starting point. */
export const RESUME_RULE_DEFAULTS: ResumeRules = {
  maxPages: 2,
  maxProjects: 3,
  maxSkills: 20,
};

/** Invalid or missing JSON gives `{}`; never throws. */
export function parseResumeRules(json: string | null): ResumeRules {
  if (!json) return {};
  try {
    const parsed = ResumeRulesSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}
