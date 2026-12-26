/**
 * Job details without an AI model: what the app can know from the fields the
 * user filled in, plus weak guesses used only to pre-fill those fields.
 */
import type { JobDetailsJSON } from "@/types/resume";

/** A complete, schema-valid `JobDetailsJSON` with every unknown field null. */
export function buildJobDetails(input: {
  title: string;
  company: string;
  description: string;
  city?: string | null;
}): JobDetailsJSON {
  return {
    job: {
      job_title: input.title.trim() || "Untitled role",
      job_role_category: null,
      seniority_level: null,
      employment_type: null,
      workplace_type: null,
      reposted_status: null,
      application_volume_indicator: null,
    },
    company: {
      company_name: input.company.trim() || "Unknown company",
      company_industry: null,
      company_description: null,
      company_market_position: null,
      company_location_city: input.city?.trim() || null,
      company_location_country: null,
      office_location_details: null,
    },
    location: {
      city: input.city?.trim() || null,
      state_or_region: null,
      country: null,
      onsite_required: null,
    },
    responsibilities: {
      core_responsibilities: null,
      technical_responsibilities: null,
      collaboration_teams: null,
      architecture_responsibilities: null,
      performance_and_quality_expectations: null,
    },
    requirements: {
      required_experience_years: null,
      primary_technologies: null,
      programming_languages: null,
      frameworks_libraries: null,
      api_knowledge: null,
      version_control_tools: null,
      ux_ui_knowledge: null,
      soft_skills: null,
      language_requirements: null,
    },
    nice_to_have: {
      ci_cd_experience: null,
      testing_experience: null,
      cloud_platforms: null,
      domain_interest: null,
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
      flexibility: null,
      office_perks: null,
      team_culture: null,
      events_and_travel: null,
    },
    contact: {
      recruiter_name: null,
      recruiter_role: null,
      contact_email: null,
      contact_phone: null,
      contact_whatsapp_available: null,
    },
    raw_description: input.description,
  };
}

// ponytail: measured on 130 real postings the first line is the title in
// about 60% and this company pattern hits about 30%, so both only pre-fill
// editable fields. Upgrade path is an AI parse, not a cleverer regex.
const COMPANY_PATTERN =
  /(?:\bat|\bbei|@)\s+([A-ZÄÖÜ][\w&.\-äöüÄÖÜß]*(?: [A-ZÄÖÜ&][\w&.\-äöüÄÖÜß]*){0,3})/;

export function guessTitleAndCompany(description: string): {
  title?: string;
  company?: string;
} {
  const firstLine = description
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean);
  const title =
    firstLine && firstLine.length <= 100 && !/[.!?]$/.test(firstLine)
      ? firstLine
      : undefined;
  const company = description
    .slice(0, 600)
    .match(COMPANY_PATTERN)?.[1]
    // A full stop followed by a space ends the sentence, and so the name.
    .split(/[.!?] /)[0]
    .replace(/[.,;:]+$/, "");
  return { title, company };
}

/**
 * Title and company from a job page's own metadata: JSON-LD `JobPosting`,
 * then `og:title` / `<title>` (LinkedIn: "Company hiring Title in City").
 */
export function extractPostingMeta(html: string): {
  title?: string;
  company?: string;
} {
  for (const block of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      const parsed: unknown = JSON.parse(block[1]);
      for (const node of Array.isArray(parsed) ? parsed : [parsed]) {
        if (!node || typeof node !== "object") continue;
        const n = node as Record<string, unknown>;
        if (n["@type"] !== "JobPosting") continue;
        const org = n.hiringOrganization as Record<string, unknown> | undefined;
        const title = typeof n.title === "string" ? n.title : undefined;
        const company = typeof org?.name === "string" ? org.name : undefined;
        if (title)
          return { title: clean(title), company: company && clean(company) };
      }
    } catch {
      // Malformed JSON-LD: try the next source.
    }
  }

  const raw =
    html.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i
    )?.[1] ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
  if (!raw) return {};
  const text = clean(raw);

  const hiring = text.match(
    /^(.+?) hiring (.+?)(?: in .+?)?(?: \| LinkedIn)?$/
  );
  if (hiring) return { company: hiring[1], title: hiring[2] };

  // "Title at Company", "Title - Company", "Title | Company"
  const split = text.match(
    /^(.+?)\s+(?:at|bei|[-–|@])\s+(.+?)(?:\s+[-–|].*)?$/
  );
  if (split) return { title: split[1], company: split[2] };
  return { title: text };
}

function clean(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}
