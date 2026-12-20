import { describe, expect, it } from "vitest";

import { ReaderPersonaSchema } from "@/types/readerPersona";
import { JobDetailsSchema } from "@/types/resume";

const persona = {
  role: "hr_screener",
  seniority: "HR generalist at a large company",
  scansFor: ["Deutsch C1", "5 Jahre Erfahrung"],
  putOffBy: ["Lücken"],
  tone: "formal",
  language: "de",
  evidence: ["Bewerbung an unsere HR-Abteilung"],
};

// A job-details object as stored before readerPersona existed.
const oldJobDetails = {
  job: {
    job_title: "Engineer",
    job_role_category: null,
    seniority_level: null,
    employment_type: null,
    workplace_type: null,
    reposted_status: null,
    application_volume_indicator: null,
  },
  company: {
    company_name: "Acme",
    company_industry: null,
    company_description: null,
    company_market_position: null,
    company_location_city: null,
    company_location_country: null,
    office_location_details: null,
  },
  location: {
    city: null,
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
  raw_description: "We are hiring.",
};

describe("ReaderPersonaSchema", () => {
  it("accepts a full persona", () => {
    expect(ReaderPersonaSchema.safeParse(persona).success).toBe(true);
  });

  it("rejects a bad role, tone or language", () => {
    expect(
      ReaderPersonaSchema.safeParse({ ...persona, role: "ceo" }).success
    ).toBe(false);
    expect(
      ReaderPersonaSchema.safeParse({ ...persona, tone: "rude" }).success
    ).toBe(false);
    expect(
      ReaderPersonaSchema.safeParse({ ...persona, language: "fr" }).success
    ).toBe(false);
  });

  it("caps scansFor and putOffBy at 6 and evidence at 4", () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`);
    expect(
      ReaderPersonaSchema.safeParse({ ...persona, scansFor: many(7) }).success
    ).toBe(false);
    expect(
      ReaderPersonaSchema.safeParse({ ...persona, putOffBy: many(7) }).success
    ).toBe(false);
    expect(
      ReaderPersonaSchema.safeParse({ ...persona, evidence: many(5) }).success
    ).toBe(false);
    expect(
      ReaderPersonaSchema.safeParse({
        ...persona,
        scansFor: many(6),
        evidence: many(4),
      }).success
    ).toBe(true);
  });
});

describe("JobDetailsSchema.readerPersona", () => {
  it("still parses an old job-details object without the field", () => {
    const parsed = JobDetailsSchema.safeParse(oldJobDetails);
    expect(parsed.success).toBe(true);
    expect(parsed.data?.readerPersona).toBeUndefined();
  });

  it("accepts null and a full persona, and rejects a malformed one", () => {
    expect(
      JobDetailsSchema.safeParse({ ...oldJobDetails, readerPersona: null })
        .success
    ).toBe(true);
    expect(
      JobDetailsSchema.parse({ ...oldJobDetails, readerPersona: persona })
        .readerPersona?.role
    ).toBe("hr_screener");
    expect(
      JobDetailsSchema.safeParse({
        ...oldJobDetails,
        readerPersona: { ...persona, role: "ceo" },
      }).success
    ).toBe(false);
  });
});
