// @vitest-environment node
// Real PDF rendering in plain Node, like render.test.ts.
import { describe, expect, it, vi } from "vitest";

import { renderResumePdf } from "@/mcp/render";
import { getJobTool, getPromptTool, McpDeps, submitTool } from "@/mcp/server";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { ReaderPersona } from "@/types/readerPersona";

import { fixture } from "../pdf/parityFixture";

const persona: ReaderPersona = {
  role: "hr_screener",
  seniority: "HR generalist",
  scansFor: ["Deutsch C1"],
  putOffBy: [],
  tone: "formal",
  language: "de",
  evidence: ["Bewerbung an unsere HR-Abteilung"],
};

const details = (readerPersona?: ReaderPersona | null) => ({
  job: { job_title: "Engineer" },
  company: { company_name: "Acme" },
  location: {},
  contact: {},
  // Long enough that the posting is sent as it is, not as structured fields.
  raw_description: "We are hiring an engineer. ".repeat(40),
  readerPersona,
});

const customization = { ...DEFAULT_CUSTOMIZATION, fontFamily: "Helvetica" };

function makeDeps(
  readerPersona: ReaderPersona | null | undefined,
  overrides: Partial<McpDeps> = {}
): McpDeps {
  return {
    getJob: vi.fn().mockResolvedValue({
      id: 1,
      role: "Engineer",
      status: "APPLIED",
      company: { name: "Acme" },
      details: details(readerPersona),
      url: null,
      notes: null,
    }),
    getResumeByJobId: vi.fn().mockResolvedValue({
      contentJson: fixture,
      customizations: customization,
      atsAnalysis: null,
      fitCheck: null,
    }),
    getCoverLetterByJobId: vi.fn().mockRejectedValue(new Error("none")),
    getProfileById: vi.fn().mockResolvedValue(null),
    getResumeRules: vi.fn().mockResolvedValue(null),
    renderResumePdf,
    ...overrides,
  } as unknown as McpDeps;
}

describe("get_prompt for the review purposes", () => {
  it.each(["analyze_fit", "analyze_document"] as const)(
    "%s carries the rendered page and the job's reader",
    async (purpose) => {
      const result = await getPromptTool(makeDeps(persona), {
        purpose,
        jobId: 1,
      });
      const text = `${result.systemPrompt}\n${result.userPrompt}`;
      expect(text).toContain("THE PDF THE READER OPENS");
      expect(text).toContain("high-throughput data platforms");
      expect(text).toContain("an HR screener");
    },
    30_000
  );

  it("still builds the prompt, without the page, when rendering fails", async () => {
    const deps = makeDeps(persona, {
      renderResumePdf: vi.fn().mockRejectedValue(new Error("no DOM")),
    });
    const result = await getPromptTool(deps, {
      purpose: "analyze_fit",
      jobId: 1,
    });
    expect(result.userPrompt).not.toContain("THE PDF THE READER OPENS");
    expect(result.userPrompt).toContain("CANDIDATE RESUME");
  });

  it("leaves both out for a job with no persona and no resume row", async () => {
    const deps = makeDeps(undefined, {
      getResumeByJobId: vi.fn().mockRejectedValue(new Error("none")),
      renderResumePdf: vi.fn(),
    });
    const result = await getPromptTool(deps, {
      purpose: "analyze_fit",
      jobId: 1,
      input: { resume: fixture },
    });
    const text = `${result.systemPrompt}\n${result.userPrompt}`;
    expect(text).not.toContain("THE PDF THE READER OPENS");
    expect(text).not.toContain("Who reads this");
    expect(deps.renderResumePdf).not.toHaveBeenCalled();
  });

  it("gives the writing prompts the job's reader", async () => {
    for (const purpose of [
      "generate_tailored_resume",
      "generate_cover_letter",
    ] as const) {
      const result = await getPromptTool(makeDeps(persona), {
        purpose,
        jobId: 1,
        input: { baseProfile: fixture, resume: fixture },
      });
      expect(`${result.systemPrompt}\n${result.userPrompt}`).toContain(
        "an HR screener"
      );
    }
  });
});

describe("get_job and submit parse_job", () => {
  it("get_job returns the persona, or null for an old job", async () => {
    expect(await getJobTool(makeDeps(persona), { jobId: 1 })).toMatchObject({
      readerPersona: persona,
    });
    expect(await getJobTool(makeDeps(undefined), { jobId: 1 })).toMatchObject({
      readerPersona: null,
    });
  });

  const extraction = {
    job_title: "Engineer",
    seniority_level: "",
    employment_type: "",
    workplace_type: "",
    company_name: "Acme",
    company_industry: "",
    company_description: "",
    city: "",
    state_or_region: "",
    country: "",
    responsibilities: [],
    must_have_skills: [],
    nice_to_have_skills: [],
    soft_skills: [],
    language_requirements: [],
    required_experience_years: null,
    benefits: [],
    recruiter_name: "",
    recruiter_role: "",
    contact_email: "",
    contact_phone: "",
    description_start: "We are hiring",
    description_end: "Apply today",
  };

  async function bookmark(result: unknown) {
    const deps = makeDeps(undefined, {
      findJobByUrl: vi.fn().mockResolvedValue(null),
      getAllJob: vi.fn().mockResolvedValue([]),
      getAllProfiles: vi.fn().mockResolvedValue([{ id: 1, label: "A" }]),
      createJob: vi.fn().mockResolvedValue({ jobId: 7 }),
    });
    const out = await submitTool(deps, {
      purpose: "parse_job",
      result,
      input: {
        bookmark: true,
        url: "https://example.com/j",
        jobDescription: "We are hiring an engineer. Apply today",
      },
    });
    return { out, deps };
  }

  it("keeps a valid persona on the saved job details", async () => {
    const { out, deps } = await bookmark({
      ...extraction,
      readerPersona: persona,
    });
    expect(out).toMatchObject({ ok: true, jobId: 7 });
    expect(deps.createJob).toHaveBeenCalledWith(
      expect.objectContaining({
        jobDetails: expect.objectContaining({ readerPersona: persona }),
      })
    );
  });

  it("saves null, and does not fail, when the persona is missing or malformed", async () => {
    for (const result of [
      extraction,
      { ...extraction, readerPersona: { role: "ceo" } },
    ]) {
      const { out, deps } = await bookmark(result);
      expect(out).toMatchObject({ ok: true, jobId: 7 });
      expect(deps.createJob).toHaveBeenCalledWith(
        expect.objectContaining({
          jobDetails: expect.objectContaining({ readerPersona: null }),
        })
      );
    }
  });
});
