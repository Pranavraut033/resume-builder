import { z } from "zod";

import type { JobDetailsJSON } from "./resume";

const text = (description: string) => z.string().describe(description);
const list = (description: string) => z.array(z.string()).describe(description);

/**
 * What a model is asked for when it parses a posting. `JobDetailsSchema` is
 * the stored shape and stays as it is for existing rows; `toJobDetails` maps
 * this onto it.
 *
 * "Not stated" is `""`/`[]` rather than null because every nullable field is a
 * union and Anthropic rejects a constrained schema with more than 16 of them.
 *
 * The posting text itself is never asked for: the caller already has it, so
 * the model only marks where the description starts and ends.
 */
export const JobExtractionSchema = z.object({
  job_title: z.string(),
  seniority_level: z.string(),
  employment_type: text("e.g. Full-time, Contract"),
  workplace_type: text("Remote, Hybrid or On-site"),
  company_name: z.string(),
  company_industry: z.string(),
  company_description: text("One sentence on what the company does"),
  city: z.string(),
  state_or_region: z.string(),
  country: text(
    "English country name of the job, or of the company if only that is given"
  ),
  responsibilities: list("Main duties, one short phrase each"),
  must_have_skills: list(
    "Required skills, technologies, degrees and certifications, one per item"
  ),
  nice_to_have_skills: list("Preferred or optional skills, one per item"),
  soft_skills: z.array(z.string()),
  language_requirements: list('Spoken languages with level, e.g. "German B2"'),
  required_experience_years: z
    .number()
    .nullable()
    .describe("Minimum years required, null if not stated"),
  benefits: list("Pay, perks and flexibility, one short phrase each"),
  recruiter_name: z.string(),
  recruiter_role: z.string(),
  contact_email: z.string(),
  contact_phone: z.string(),
  description_start: text(
    "First 8 words of the actual job posting, copied exactly, skipping any site navigation before it"
  ),
  description_end: text(
    "Last 8 words of the actual job posting, copied exactly, before any related jobs, forms or footer"
  ),
});

export type JobExtractionJSON = z.infer<typeof JobExtractionSchema>;

// A slice shorter than this means the markers matched the wrong place.
const MIN_SLICE_CHARS = 300;
// Fewer words than this could match anywhere.
const MIN_MARKER_WORDS = 3;

/** Matches the marker's words in order, whatever whitespace, quotes or punctuation sit between them. */
function markerPattern(marker: string): RegExp | null {
  const words = marker.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < MIN_MARKER_WORDS) return null;
  return new RegExp(words.join("[^\\p{L}\\p{N}]+"), "giu");
}

/**
 * Cut the posting out of a fetched page using the model's start/end markers.
 * Returns the whole source whenever the markers can't be trusted: extra page
 * text is harmless, a wrongly shortened posting isn't.
 */
export function slicePosting(
  source: string,
  startMarker: string,
  endMarker: string
): string {
  const full = source.trim();
  const startPattern = markerPattern(startMarker);
  const endPattern = markerPattern(endMarker);
  if (!startPattern || !endPattern) return full;

  const start = full.search(startPattern);
  if (start === -1) return full;

  const lastEnd = [...full.slice(start).matchAll(endPattern)].at(-1);
  if (!lastEnd) return full;

  const end = start + lastEnd.index + lastEnd[0].length;
  const closing = full.slice(end).match(/^[.!?)\]"'”’]+/)?.[0].length ?? 0;
  const posting = full.slice(start, end + closing);
  return posting.length < MIN_SLICE_CHARS ? full : posting;
}

/** Expand an extraction into the stored `JobDetailsJSON` shape. */
export function toJobDetails(
  extraction: JobExtractionJSON,
  sourceText: string
): JobDetailsJSON {
  const str = (value: string) => value.trim() || null;
  const arr = (value: string[]) => (value.length > 0 ? value : null);

  return {
    job: {
      job_title: extraction.job_title,
      job_role_category: null,
      seniority_level: str(extraction.seniority_level),
      employment_type: str(extraction.employment_type),
      workplace_type: str(extraction.workplace_type),
      reposted_status: null,
      application_volume_indicator: null,
    },
    company: {
      company_name: extraction.company_name,
      company_industry: str(extraction.company_industry),
      company_description: str(extraction.company_description),
      company_market_position: null,
      // The job table and page show the company's location, and postings
      // rarely state one separately from the job's.
      company_location_city: str(extraction.city),
      company_location_country: str(extraction.country),
      office_location_details: null,
    },
    location: {
      city: str(extraction.city),
      state_or_region: str(extraction.state_or_region),
      country: str(extraction.country),
      onsite_required: null,
    },
    responsibilities: {
      core_responsibilities: arr(extraction.responsibilities),
      technical_responsibilities: null,
      collaboration_teams: null,
      architecture_responsibilities: null,
      performance_and_quality_expectations: null,
    },
    requirements: {
      required_experience_years: extraction.required_experience_years,
      primary_technologies: arr(extraction.must_have_skills),
      programming_languages: null,
      frameworks_libraries: null,
      api_knowledge: null,
      version_control_tools: null,
      ux_ui_knowledge: null,
      soft_skills: arr(extraction.soft_skills),
      language_requirements: arr(extraction.language_requirements),
    },
    nice_to_have: {
      ci_cd_experience: null,
      testing_experience: null,
      cloud_platforms: null,
      domain_interest: arr(extraction.nice_to_have_skills),
    },
    tech_stack: {
      frontend_stack: null,
      backend_stack: null,
      database: null,
      cloud_stack: null,
      devops_tools: null,
    },
    benefits: {
      compensation_type: null,
      work_environment: null,
      career_growth_opportunities: null,
      flexibility: arr(extraction.benefits),
      office_perks: null,
      team_culture: null,
      events_and_travel: null,
    },
    contact: {
      recruiter_name: str(extraction.recruiter_name),
      recruiter_role: str(extraction.recruiter_role),
      contact_email: str(extraction.contact_email),
      contact_phone: str(extraction.contact_phone),
      contact_whatsapp_available: null,
    },
    raw_description: slicePosting(
      sourceText,
      extraction.description_start,
      extraction.description_end
    ),
  };
}
