// Types for resume data structure

import { z } from "zod";

import { sanitizeUntrustedText } from "@/lib/llm/prompts/sanitize";

import { ReaderPersonaSchema } from "./readerPersona";

import type { DocumentAnalysisJSON } from "./documentAnalysis";

// Job Identification
const JobIdentificationSchema = z.object({
  job_title: z.string(),
  job_role_category: z.string().nullable(),
  seniority_level: z.string().nullable(),
  employment_type: z.string().nullable(),
  workplace_type: z.string().nullable(),
  reposted_status: z.boolean().nullable(),
  application_volume_indicator: z.string().nullable(),
});

// Company Information
const CompanyInfoSchema = z.object({
  company_name: z.string(),
  company_industry: z.string().nullable(),
  company_description: z.string().nullable(),
  company_market_position: z.string().nullable(),
  company_location_city: z.string().nullable(),
  company_location_country: z.string().nullable(),
  office_location_details: z.string().nullable(),
});

// Job Location
const JobLocationSchema = z.object({
  city: z.string().nullable(),
  state_or_region: z.string().nullable(),
  country: z.string().nullable(),
  onsite_required: z.boolean().nullable(),
});

// Responsibilities
const ResponsibilitiesSchema = z.object({
  core_responsibilities: z.array(z.string()).nullable(),
  technical_responsibilities: z.array(z.string()).nullable(),
  collaboration_teams: z.array(z.string()).nullable(),
  architecture_responsibilities: z.array(z.string()).nullable(),
  performance_and_quality_expectations: z.array(z.string()).nullable(),
});

// Required Skills & Experience
const RequiredSkillsSchema = z.object({
  required_experience_years: z.number().nullable(),
  primary_technologies: z.array(z.string()).nullable(),
  programming_languages: z.array(z.string()).nullable(),
  frameworks_libraries: z.array(z.string()).nullable(),
  api_knowledge: z.array(z.string()).nullable(),
  version_control_tools: z.array(z.string()).nullable(),
  ux_ui_knowledge: z.array(z.string()).nullable(),
  soft_skills: z.array(z.string()).nullable(),
  language_requirements: z.array(z.string()).nullable(),
});

// Nice-to-Have Skills
const NiceToHaveSkillsSchema = z.object({
  ci_cd_experience: z.array(z.string()).nullable(),
  testing_experience: z.array(z.string()).nullable(),
  cloud_platforms: z.array(z.string()).nullable(),
  domain_interest: z.array(z.string()).nullable(),
});

// Tech Stack
const TechStackSchema = z.object({
  frontend_stack: z.array(z.string()).nullable(),
  backend_stack: z.array(z.string()).nullable(),
  database: z.array(z.string()).nullable(),
  cloud_stack: z.array(z.string()).nullable(),
  devops_tools: z.array(z.string()).nullable(),
});

// Benefits & Offerings
const BenefitsSchema = z.object({
  compensation_type: z.string().nullable(),
  work_environment: z.string().nullable(),
  career_growth_opportunities: z.boolean().nullable(),
  flexibility: z.array(z.string()).nullable(),
  office_perks: z.array(z.string()).nullable(),
  team_culture: z.array(z.string()).nullable(),
  events_and_travel: z.array(z.string()).nullable(),
});

// Application & Contact
const ContactSchema = z.object({
  recruiter_name: z.string().nullable(),
  recruiter_role: z.string().nullable(),
  contact_email: z.string().nullable(),
  contact_phone: z.string().nullable(),
  contact_whatsapp_available: z.boolean().nullable(),
});

// Complete Job Details Schema
export const JobDetailsSchema = z.object({
  job: JobIdentificationSchema,
  company: CompanyInfoSchema,
  location: JobLocationSchema,
  responsibilities: ResponsibilitiesSchema,
  requirements: RequiredSkillsSchema,
  nice_to_have: NiceToHaveSkillsSchema,
  tech_stack: TechStackSchema,
  benefits: BenefitsSchema,
  contact: ContactSchema,
  raw_description: z.string(),
  // Who reads the application, guessed from the posting. Old jobs have none.
  readerPersona: ReaderPersonaSchema.nullable().optional(),
});

// TypeScript type derived from schema
export type JobDetailsJSON = z.infer<typeof JobDetailsSchema>;
export type Responsibilities = z.infer<typeof ResponsibilitiesSchema>;
export type RequiredSkills = z.infer<typeof RequiredSkillsSchema>;
export type NiceToHaveSkills = z.infer<typeof NiceToHaveSkillsSchema>;
export type TechStack = z.infer<typeof TechStackSchema>;
export type Benefits = z.infer<typeof BenefitsSchema>;
export type JobIdentification = z.infer<typeof JobIdentificationSchema>;
export type CompanyInfo = z.infer<typeof CompanyInfoSchema>;

// Resume Parsing Schema for structured output
export const ContactInfoSchema = z.object({
  name: z.string(),
  headline: z.string().nullable(),
  email: z.string(),
  phone: z.string().nullable(),
  location: z.string().nullable(),
  linkedin: z.string().nullable(),
  github: z.string().nullable(),
  website: z.string().nullable(),
  // Work authorization / visa status, e.g. "EU Blue Card", "Chancenkarte
  // (eligible to work in Germany)", "US Citizen", "Requires sponsorship".
  // Standard resume/ATS field name — see the German-market region guidance,
  // which treats a silent value here as the most common real knockout.
  workAuthorization: z.string().nullable(),
  // Nationality, e.g. "German", "Indian, EU Blue Card holder" — the German
  // CV convention calls this out explicitly so the reader can tell whether a
  // visa is needed. Ad-dependent like workAuthorization: some postings ask
  // it be omitted, so it must stay a plain optional field, never forced.
  nationality: z.string().nullable(),
  // Date of birth, free-text (e.g. "15.03.1990") so the user's locale/format
  // choice passes through unchanged. Disputed across German-market sources
  // (expected / recommended / optional / read-the-ad) — never auto-filled,
  // omittable per job like workAuthorization/nationality.
  dateOfBirth: z.string().nullable(),
  // Base64 data URL (e.g. "data:image/png;base64,..."). Stored inline like
  // every other resume field — never interpolated into an LLM prompt (see
  // resumeJsonToCompactPositional below).
  photoDataUrl: z.string().nullable(),
});

export const ExperienceSchema = z.object({
  company: z.string(),
  role: z.string(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  description: z.string(),
  achievements: z.array(z.string()),
});

export const ProjectSchema = z.object({
  name: z.string(),
  description: z.string(),
  technologies: z.array(z.string()),
  url: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
});

export const EducationSchema = z.object({
  institution: z.string(),
  degree: z.string(),
  field: z.string(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  gpa: z.string().nullable(),
  // `.nullable()` (not `.optional()`) for OpenAI strict mode — see SkillSchema.
  description: z.string().nullable(),
});

export const CertificationSchema = z.object({
  name: z.string(),
  issuer: z.string(),
  date: z.string(),
  url: z.string().nullable(),
});

export const PublicationSchema = z.object({
  title: z.string(),
  authors: z.array(z.string()),
  venue: z.string(),
  date: z.string(),
  url: z.string().nullable(),
  doi: z.string().nullable(),
});

export const LanguageSchema = z.object({
  name: z.string(),
  proficiency: z.string(),
});

export const VolunteerSchema = z.object({
  organization: z.string(),
  role: z.string(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  description: z.string(),
});

export const AwardSchema = z.object({
  title: z.string(),
  issuer: z.string(),
  date: z.string(),
  description: z.string().nullable(),
});

// Canonical built-in section ids — single source of truth for section
// ordering, replacing the old mismatched V2SectionId (7) / TXT (7) / template
// internal key (11) lists.
export const BUILTIN_SECTION_IDS = [
  "header",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "publications",
  "languages",
  "volunteer",
  "awards",
  "hobbies",
] as const;

export type BuiltinSectionId = (typeof BUILTIN_SECTION_IDS)[number];

// Built-ins small enough to move between the side and main column of a
// 2-column template without leaving that column looking sparse. Experience/
// summary/projects/volunteer stay pinned to the main column — see
// SectionOutlinePanel.tsx, the only place that reads this for UI purposes.
export const COLUMN_MOVABLE_SECTION_IDS = [
  "skills",
  "education",
  "certifications",
  "languages",
  "awards",
  "hobbies",
  "publications",
] as const;

export const BUILTIN_SECTION_LABELS: Record<BuiltinSectionId, string> = {
  header: "Personal Info",
  summary: "Summary",
  experience: "Experience",
  education: "Education",
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  publications: "Publications",
  languages: "Languages",
  volunteer: "Volunteer",
  awards: "Awards",
  hobbies: "Hobbies & Interests",
};

// ponytail: custom-section content starts at bullets/text only. Add a
// "timeline" (dated entries) shape when a user actually needs one — the enum
// slot is reserved below, the UI/content model isn't built yet.
export const CustomSectionSchema = z.object({
  id: z.string(), // uuid; referenced by sectionLayout.order
  title: z.string(),
  type: z.enum(["bullets", "text", "timeline"]).default("bullets"),
  items: z.array(z.string()).default([]),
});

export type CustomSection = z.infer<typeof CustomSectionSchema>;

// Section order/visibility/custom-section structure. Optional + every field
// defaulted so existing rows (no sectionLayout) parse fine — buildSections()
// falls back to BUILTIN_SECTION_IDS order with nothing hidden/custom.
export const SectionLayoutSchema = z.object({
  order: z.array(z.string()),
  hidden: z.array(z.string()).default([]),
  custom: z.array(CustomSectionSchema).default([]),
  // Per-section column override (0 = side/sidebar, 1 = main), keyed by
  // section id so each custom section gets its own slot instead of sharing
  // TemplateConfig.sectionColumn's single "custom" key. Only consulted by
  // buildSections() for ids in COLUMN_MOVABLE_SECTION_IDS (or custom
  // sections) on a 2-column template — see buildSections.ts.
  columns: z
    .record(z.string(), z.union([z.literal(0), z.literal(1)]))
    .default({}),
});

export type SectionLayout = z.infer<typeof SectionLayoutSchema>;

/**
 * Resolve a resume's effective section layout. Pre-engine rows have no
 * `sectionLayout` — fall back to the canonical built-in order with nothing
 * hidden/custom, so old rows render identically until the user reorders and
 * it gets persisted. Lazy migration: no backfill script needed.
 *
 * Rows that already have a persisted `sectionLayout` predate any built-in
 * section id added later (e.g. `hobbies`) and won't include it in `order` —
 * see `missingBuiltinSections()` for how the Sections drawer offers adding
 * it back.
 */
export function getSectionLayout(resume: ResumeJSON): SectionLayout {
  return (
    resume.sectionLayout ?? {
      order: [...BUILTIN_SECTION_IDS],
      hidden: [],
      custom: [],
      columns: {},
    }
  );
}

/** Built-in sections not present in `layout.order` — addable from the Sections drawer. */
export function missingBuiltinSections(
  layout: SectionLayout
): BuiltinSectionId[] {
  return BUILTIN_SECTION_IDS.filter((id) => !layout.order.includes(id));
}

/** Whether a section id may be dragged between the side and main column. */
export function canMoveColumn(id: string, layout: SectionLayout): boolean {
  return (
    (COLUMN_MOVABLE_SECTION_IDS as readonly string[]).includes(id) ||
    layout.custom.some((c) => c.id === id)
  );
}

export const SkillSchema = z.object({
  name: z.string(),
  // `.nullable()` (not `.optional()`) so every field stays in the JSON
  // schema's `required` list — OpenAI's structured-outputs API rejects
  // optional-without-nullable fields (see other `.nullable()` fields in
  // this file for the same convention).
  category: z.string().nullable(),
  tier: z.enum(["primary", "secondary"]).nullable(),
});
export type Skill = z.infer<typeof SkillSchema>;

/**
 * Normalize a skills value read off a DB JSON blob into `Skill[]`.
 *
 * Existing rows stored `skillsJson` as a flat `string[]` (e.g.
 * `["React", "TypeScript"]`) before grouping/tiering was introduced. Map
 * legacy string entries to `{ name, category: null, tier: null }` and
 * validate/pass through object entries, so every DB-read boundary produces
 * the current `Skill[]` shape regardless of when the row was written.
 * Entries that don't validate as either shape are dropped rather than
 * throwing — a malformed skill shouldn't fail the whole read.
 */
export function normalizeSkills(raw: unknown): Skill[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): Skill[] => {
    if (typeof entry === "string")
      return [{ name: entry, category: null, tier: null }];
    const parsed = SkillSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * Normalize an education value read off a DB JSON blob into `Education[]`.
 * Rows written before `description` existed lack it; default it to null so
 * `applyResumeOps`' whole-resume `ResumeSchema` validation keeps accepting
 * them. Permissive like `normalizeSkills`: non-object entries are dropped.
 */
export function normalizeEducation(raw: unknown): Education[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): Education[] =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? [{ ...(entry as Education), description: entry.description ?? null }]
      : []
  );
}

export const ResumeSchema = z.object({
  header: ContactInfoSchema,
  summary: z.string(),
  experience: z.array(ExperienceSchema),
  projects: z.array(ProjectSchema),
  skills: z.array(SkillSchema),
  education: z.array(EducationSchema),
  certifications: z.array(CertificationSchema),
  publications: z.array(PublicationSchema).nullable(),
  languages: z.array(LanguageSchema).nullable(),
  volunteer: z.array(VolunteerSchema).nullable(),
  awards: z.array(AwardSchema).nullable(),
  hobbies: z.array(z.string()).nullable(),
  sectionLayout: SectionLayoutSchema.nullable(),
});

export type ResumeJSON = z.infer<typeof ResumeSchema>;

/** What a model fills in when importing a resume: no photo or layout, which text can't supply. */
export const ResumeImportSchema = ResumeSchema.omit({
  sectionLayout: true,
}).extend({ header: ContactInfoSchema.omit({ photoDataUrl: true }) });

export type ResumeField = keyof typeof ResumeSchema.shape;

export const RESUME_FIELD_NAMES = Object.keys(
  ResumeSchema.shape
) as ResumeField[];

export function getResumeSchemaForPrompt(): string {
  return JSON.stringify(z.toJSONSchema(ResumeSchema), null, 2);
}
export type ContactInfo = z.infer<typeof ContactInfoSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type Certification = z.infer<typeof CertificationSchema>;
export type Publication = z.infer<typeof PublicationSchema>;
export type Language = z.infer<typeof LanguageSchema>;
export type Volunteer = z.infer<typeof VolunteerSchema>;
export type Award = z.infer<typeof AwardSchema>;

export function documentAnalysisToCompactPositional(
  documentAnalysis: DocumentAnalysisJSON
): string {
  // Sanitized before returning: this compact string is interpolated
  // unescaped (`{{{documentAnalysis}}}`) into a `---`-fenced prompt block — a
  // document analysis field (e.g. `summary`, `why`, `original`) that itself
  // contains a standalone `---`/``` line could otherwise close the fence
  // early. See @/lib/llm/prompts/sanitize.ts.
  return sanitizeUntrustedText(`
DocumentFindings:
${documentAnalysis.findings
  .map(
    (finding) =>
      `${finding.path}|${finding.original}|${finding.suggestion}|${finding.kind}|${finding.severity}|${finding.why}|${finding.source}`
  )
  .join("\n")}
DocumentAnalysisSummary:
${documentAnalysis.summary}`);
}

export function resumeJsonToCompactPositional(resume: ResumeJSON): string {
  // Sanitized before returning: this compact string is interpolated
  // unescaped (`{{{resume}}}`/`{{{baseProfile}}}`) into `---`-fenced prompt
  // blocks — free-text fields like `summary`, `description`, or
  // `achievements` that themselves contain a standalone `---`/``` line could
  // otherwise close the fence early. See @/lib/llm/prompts/sanitize.ts.
  return sanitizeUntrustedText(`
  ${[
    resume.header.name,
    resume.header.email,
    resume.header.phone,
    resume.header.location,
    resume.header.linkedin,
    resume.header.github,
    resume.header.website,
    // Labeled, unlike the fields above — email/phone/URLs are self-evident
    // by pattern, but a bare "EU Blue Card" string is indistinguishable
    // from a second location once list-filtering shifts its position. An
    // unlabeled knockout-relevant field is exactly the parsing failure mode
    // the German-CV corpus flags (label grades explicitly; "Abitur, 2.1"
    // isn't read as a grade, "Final grade: 2.1" is) — see regionGuidance.ts.
    resume.header.workAuthorization &&
      `Work Authorization: ${resume.header.workAuthorization}`,
    resume.header.nationality && `Nationality: ${resume.header.nationality}`,
    resume.header.dateOfBirth && `Date of Birth: ${resume.header.dateOfBirth}`,
  ]
    .filter(Boolean)
    .join("|")}
  ${resume.summary}
  ${resume.experience
    .map(
      (exp) =>
        `${exp.company}|${exp.role}|${exp.startDate}|${exp.endDate || "Present"}|${exp.description}|${exp.achievements.join(";")}`
    )
    .join("\n")}
  ${resume.projects
    .map(
      (proj) =>
        `${proj.name}|${proj.description}|${proj.technologies.join(",")}|${proj.url || ""}|${proj.startDate || ""}|${proj.endDate || ""}`
    )
    .join("\n")}
  ${resume.skills.map((skill) => skill.name).join(",")}
  ${resume.education
    .map(
      (edu) =>
        `${edu.institution}|${edu.degree}|${edu.field}|${edu.startDate}|${edu.endDate || ""}|${edu.gpa || ""}|${edu.description || ""}`
    )
    .join("\n")}
  ${resume.certifications
    .map((cert) => `${cert.name}|${cert.issuer}|${cert.date}|${cert.url || ""}`)
    .join("\n")}
  ${
    resume.publications
      ?.map(
        (pub) =>
          `${pub.title}|${pub.authors.join(",")}|${pub.venue}|${pub.date}|${pub.url || ""}|${pub.doi || ""}`
      )
      .join("\n") || ""
  }
  ${
    resume.languages
      ?.map((lang) => `${lang.name}|${lang.proficiency}`)
      .join("\n") || ""
  }
  ${
    resume.volunteer
      ?.map(
        (vol) =>
          `${vol.organization}|${vol.role}|${vol.startDate}|${vol.endDate || "Present"}|${vol.description}`
      )
      .join("\n") || ""
  }
  ${
    resume.awards
      ?.map(
        (award) =>
          `${award.title}|${award.issuer}|${award.date}|${award.description || ""}`
      )
      .join("\n") || ""
  }
  ${resume.hobbies?.join(", ") || ""}
  `);
}

// Below this many characters the posting text isn't a usable description on
// its own (a stub, or a bad extraction), so the parsed fields go along too.
const MIN_POSTING_CHARS = 300;

/**
 * The job as every downstream prompt sees it: a few labelled facts plus the
 * posting itself. The parsed requirement/stack/benefit lists were extracted
 * from that same posting, so sending both would bill the content twice.
 */
export function jobDetailsToCompactPositional(
  jobDetails: JobDetailsJSON
): string {
  const { job, company, location, contact, raw_description } = jobDetails;
  const hasPosting = (raw_description ?? "").trim().length >= MIN_POSTING_CHARS;

  const text = hasPosting
    ? [
        ["Title", job.job_title],
        ["Seniority", job.seniority_level],
        ["Company", company.company_name],
        ["Industry", company.company_industry],
        [
          "Location",
          [location.city, location.state_or_region, location.country]
            .filter(Boolean)
            .join(", "),
        ],
        [
          "Work type",
          [job.employment_type, job.workplace_type].filter(Boolean).join(", "),
        ],
        ["Contact", contact.recruiter_name],
      ]
        .filter(([, value]) => value)
        .map(([label, value]) => `${label}: ${value}`)
        .join("\n") + `\n\nPosting:\n${raw_description}`
    : jobDetailsToStructuredText(jobDetails);

  // Sanitized before returning: this is interpolated unescaped
  // (`{{{jobDetails}}}`) into `---`-fenced prompt blocks, and the posting is
  // user-pasted or fetched text, the primary vector for a stray `---`/```
  // line breaking the fence. See @/lib/llm/prompts/sanitize.ts.
  return sanitizeUntrustedText(text);
}

function jobDetailsToStructuredText(jobDetails: JobDetailsJSON): string {
  return `
  ${[jobDetails.job.job_title, jobDetails.job.job_role_category, jobDetails.job.seniority_level, jobDetails.job.employment_type, jobDetails.job.workplace_type, jobDetails.job.reposted_status, jobDetails.job.application_volume_indicator].filter(Boolean).join("|")}
  ${[jobDetails.company.company_name, jobDetails.company.company_industry, jobDetails.company.company_description, jobDetails.company.company_market_position, jobDetails.company.company_location_city, jobDetails.company.company_location_country, jobDetails.company.office_location_details].filter(Boolean).join("|")}
  ${[jobDetails.location.city, jobDetails.location.state_or_region, jobDetails.location.country, jobDetails.location.onsite_required].filter(Boolean).join("|")}
  ${[jobDetails.responsibilities.core_responsibilities?.join(";"), jobDetails.responsibilities.technical_responsibilities?.join(";"), jobDetails.responsibilities.collaboration_teams?.join(";"), jobDetails.responsibilities.architecture_responsibilities?.join(";"), jobDetails.responsibilities.performance_and_quality_expectations?.join(";")].filter(Boolean).join("|")}
  ${[jobDetails.requirements.required_experience_years, jobDetails.requirements.primary_technologies?.join(";"), jobDetails.requirements.programming_languages?.join(";"), jobDetails.requirements.frameworks_libraries?.join(";"), jobDetails.requirements.api_knowledge?.join(";"), jobDetails.requirements.version_control_tools?.join(";"), jobDetails.requirements.ux_ui_knowledge?.join(";"), jobDetails.requirements.soft_skills?.join(";"), jobDetails.requirements.language_requirements?.join(";")].filter(Boolean).join("|")}
  ${[jobDetails.nice_to_have.ci_cd_experience?.join(";"), jobDetails.nice_to_have.testing_experience?.join(";"), jobDetails.nice_to_have.cloud_platforms?.join(";"), jobDetails.nice_to_have.domain_interest?.join(";")].filter(Boolean).join("|")}
  ${[jobDetails.tech_stack.frontend_stack?.join(";"), jobDetails.tech_stack.backend_stack?.join(";"), jobDetails.tech_stack.database?.join(";"), jobDetails.tech_stack.cloud_stack?.join(";"), jobDetails.tech_stack.devops_tools?.join(";")].filter(Boolean).join("|")}
  ${[jobDetails.benefits.compensation_type, jobDetails.benefits.work_environment, jobDetails.benefits.career_growth_opportunities, jobDetails.benefits.flexibility?.join(";"), jobDetails.benefits.office_perks?.join(";"), jobDetails.benefits.team_culture?.join(";"), jobDetails.benefits.events_and_travel?.join(";")].filter(Boolean).join("|")}
  ${[jobDetails.contact.recruiter_name, jobDetails.contact.recruiter_role, jobDetails.contact.contact_email, jobDetails.contact.contact_phone, jobDetails.contact.contact_whatsapp_available].filter(Boolean).join("|")}
  ${jobDetails.raw_description}
  `;
}
