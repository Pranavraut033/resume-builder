import { describe, expect, it } from "vitest";

import { JobExtractionJSON, slicePosting, toJobDetails } from "./jobExtraction";
import { JobDetailsSchema } from "./resume";

const BODY = "We build payment rails for banks across Europe. ".repeat(8);
const POSTING = `About the role: we're hiring an engineer.\n${BODY}\nApply with a short note about you.`;
const PAGE = `Home Jobs Sign in\n${POSTING}\nSimilar jobs Cookie settings`;

const START = "About the role: we're hiring an engineer";
const END = "Apply with a short note about you";

describe("slicePosting", () => {
  it("cuts the posting out of the page, keeping closing punctuation", () => {
    expect(slicePosting(PAGE, START, END)).toBe(POSTING);
  });

  it("tolerates whitespace, case and quote differences in the markers", () => {
    expect(
      slicePosting(PAGE, "about the role  we’re\nhiring AN engineer", END)
    ).toBe(POSTING);
  });

  it.each([
    ["missing start", "Nothing like this appears here", END],
    ["missing end", START, "Nothing like this appears here"],
    ["reversed", END, START],
    ["empty", "", ""],
    ["too short to be unique", "the role", END],
    ["slice too short", START, START],
  ])("keeps the whole source when markers are %s", (_name, start, end) => {
    expect(slicePosting(PAGE, start, end)).toBe(PAGE);
  });
});

describe("toJobDetails", () => {
  const extraction: JobExtractionJSON = {
    job_title: "Engineer",
    seniority_level: "",
    employment_type: "Full-time",
    workplace_type: "Remote",
    company_name: "Nimbus",
    company_industry: "",
    company_description: "",
    city: "",
    state_or_region: "",
    country: "Germany",
    responsibilities: ["Own payments"],
    must_have_skills: ["Kafka"],
    nice_to_have_skills: ["Go"],
    soft_skills: [],
    language_requirements: ["German B2"],
    required_experience_years: null,
    benefits: ["Remote budget"],
    recruiter_name: "",
    recruiter_role: "",
    contact_email: "",
    contact_phone: "",
    description_start: START,
    description_end: END,
  };

  it("produces a valid stored record with unstated fields as null", () => {
    const details = toJobDetails(extraction, PAGE);

    expect(JobDetailsSchema.parse(details)).toEqual(details);
    expect(details.raw_description).toBe(POSTING);
    expect(details.job.seniority_level).toBeNull();
    expect(details.requirements.soft_skills).toBeNull();
    // The fields the job preview panel and requirement extraction read.
    expect(details.requirements.primary_technologies).toEqual(["Kafka"]);
    expect(details.nice_to_have.domain_interest).toEqual(["Go"]);
    expect(details.benefits.flexibility).toEqual(["Remote budget"]);
  });
});
