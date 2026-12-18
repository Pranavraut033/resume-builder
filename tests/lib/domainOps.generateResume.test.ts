/**
 * generateResume turns the model's list of changes into a full resume. A
 * provider (observed live with Ollama) can return a structurally valid result
 * that would gut the candidate's content, so nothing it returns may empty a
 * section or touch a field tailoring doesn't own.
 */
import { LLMProvider } from "@pranavraut033/llm-core";
import { describe, expect, it } from "vitest";

import { generateResume } from "@/lib/llm/domainOps";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

import type { TailorPatch } from "@/lib/resume/tailorPatch";

const USAGE = { promptTokens: 10, completionTokens: 10 };

// Minimal fixture — jobDetailsToCompactPositional only touches optional
// sub-fields, so empty objects for each section satisfy it.
const JOB_DETAILS = {
  job: {},
  company: {},
  location: {},
  responsibilities: {},
  requirements: {},
  nice_to_have: {},
  tech_stack: {},
  benefits: {},
  contact: {},
  raw_description: "",
} as unknown as JobDetailsJSON;

const base: ResumeJSON = {
  header: {
    name: "Jane Doe",
    email: "jane@example.com",
    headline: "Engineer",
    phone: null,
    location: null,
    linkedin: null,
    github: null,
    website: null,
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl: "data:image/png;base64,AAAA",
  },
  summary: "Experienced engineer.",
  experience: [
    {
      role: "Engineer",
      company: "Acme",
      startDate: "2020-01",
      endDate: null,
      description: "",
      achievements: ["Shipped things"],
    },
  ],
  projects: [],
  skills: [{ name: "TypeScript", category: null, tier: null }],
  education: [
    {
      institution: "State U",
      degree: "BS",
      field: "CS",
      startDate: "2012",
      endDate: "2016",
      gpa: null,
      description: null,
    },
  ],
  certifications: [],
  publications: null,
  languages: null,
  volunteer: null,
  awards: null,
  hobbies: null,
  sectionLayout: null,
};

const NO_CHANGE: TailorPatch = {
  headline: null,
  summary: null,
  experience: [],
  skills: null,
  projects: [],
  drop: {
    experience: [],
    projects: [],
    certifications: [],
    education: [],
    hobbies: [],
  },
};

async function tailorWith(patch: Partial<TailorPatch>) {
  let userPrompt = "";
  const provider = {
    runStructuredLLM: async (prompt: { userPrompt: string }) => {
      userPrompt = prompt.userPrompt;
      return { result: { ...NO_CHANGE, ...patch }, usage: USAGE };
    },
  } as unknown as LLMProvider;

  const { result } = await generateResume(
    provider,
    { baseProfile: base, jobDetails: JOB_DETAILS, atsAnalysis: null },
    { model: "test-model" }
  );
  return { result, userPrompt };
}

describe("generateResume", () => {
  it("returns a full resume with only the named fields changed", async () => {
    const { result } = await tailorWith({ summary: "Tailored summary." });

    expect(result).toEqual({ ...base, summary: "Tailored summary." });
  });

  it("keeps every section when the model tries to empty them", async () => {
    const { result } = await tailorWith({
      summary: "",
      skills: [],
      drop: { ...NO_CHANGE.drop, experience: [0], education: [0] },
    });

    expect(result).toEqual(base);
  });

  it("shows the model the headline and indices but never the photo", async () => {
    const { userPrompt } = await tailorWith({});

    expect(userPrompt).toContain("headline: Engineer");
    expect(userPrompt).toContain("experience[0] Engineer @ Acme");
    expect(userPrompt).not.toContain("base64");
  });
});
