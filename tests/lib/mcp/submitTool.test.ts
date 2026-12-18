import { describe, expect, it, vi } from "vitest";

import { getDraft } from "@/mcp/draft";
import {
  getJobStateTool,
  getPromptTool,
  listJobsTool,
  McpDeps,
  submitTool,
  toToolResult,
} from "@/mcp/server";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { DocumentAnalysisJSON } from "@/types/documentAnalysis";
import { FitCheckJSON } from "@/types/fitCheck";
import { JobExtractionJSON } from "@/types/jobExtraction";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

function makeResume(overrides: Partial<ResumeJSON> = {}): ResumeJSON {
  return {
    header: {
      name: "Jamie Rivera",
      headline: "Backend Engineer",
      email: "jamie@example.com",
      phone: "555-0100",
      location: "Austin, TX",
      linkedin: null,
      github: null,
      website: null,
      workAuthorization: null,
      nationality: null,
      dateOfBirth: null,
      photoDataUrl: null,
    },
    summary: "Backend engineer with 6 years building payment infrastructure.",
    experience: [
      {
        company: "Acme Corp",
        role: "Senior Backend Engineer",
        startDate: "2021-01",
        endDate: null,
        description: "Owns the checkout and payments platform.",
        achievements: ["Cut checkout latency 40%."],
      },
    ],
    projects: [],
    skills: [{ name: "TypeScript", category: "Languages", tier: "primary" }],
    education: [
      {
        institution: "UT Austin",
        degree: "B.S.",
        field: "Computer Science",
        startDate: "2013-08",
        endDate: "2017-05",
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
    ...overrides,
  };
}

const jobDetails: JobDetailsJSON = {
  job: {
    job_title: "Staff Backend Engineer",
    job_role_category: "Engineering",
    seniority_level: "Staff",
    employment_type: "Full-time",
    workplace_type: "Remote",
    reposted_status: false,
    application_volume_indicator: null,
  },
  company: {
    company_name: "Nimbus Systems",
    company_industry: "Fintech",
    company_description: null,
    company_market_position: null,
    company_location_city: null,
    company_location_country: null,
    office_location_details: null,
  },
  location: {
    city: null,
    state_or_region: null,
    country: "USA",
    onsite_required: false,
  },
  responsibilities: {
    core_responsibilities: ["Own the payments platform"],
    technical_responsibilities: null,
    collaboration_teams: null,
    architecture_responsibilities: null,
    performance_and_quality_expectations: null,
  },
  requirements: {
    required_experience_years: 5,
    primary_technologies: ["Kafka", "PostgreSQL"],
    programming_languages: ["TypeScript"],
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
    backend_stack: ["Node.js"],
    database: ["PostgreSQL"],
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
  raw_description: "We are hiring a Staff Backend Engineer to own payments.",
};

const documentAnalysis: DocumentAnalysisJSON = {
  v: 2,
  findings: [
    {
      path: "/skills/-",
      original: "",
      suggestion: "Kafka",
      kind: "keyword",
      severity: "warning",
      why: "JD requires Kafka; resume never states it.",
      source: "llm",
    },
  ],
  summary: "Strong coverage.",
};

const fitCheck: FitCheckJSON = {
  v: 2,
  fit_level: "stretch",
  verdict:
    "Solid backend fundamentals, but no evidence of the Kafka-scale streaming work this role needs.",
  knockout_risks: [],
  gaps: [
    {
      requirement: "5+ years operating Kafka at scale",
      severity: "major",
      gap_type: "seniority",
      evidence_in_resume: "Owns the checkout and payments platform.",
      solution: "Quantify the Kafka throughput/scale you actually owned.",
    },
  ],
  strengths: [
    {
      requirement: "Backend ownership",
      evidence: "Owns the checkout and payments platform.",
    },
  ],
};

function makeDeps(overrides: Partial<McpDeps> = {}): McpDeps {
  return {
    getJob: vi.fn().mockRejectedValue(new Error("not found")),
    getResumeByJobId: vi.fn().mockRejectedValue(new Error("not found")),
    getCoverLetterByJobId: vi.fn().mockRejectedValue(new Error("not found")),
    getAllJob: vi.fn().mockResolvedValue([]),
    getProfileById: vi
      .fn()
      .mockResolvedValue({ ...makeResume(), label: "Jamie" }),
    getAllProfiles: vi.fn().mockResolvedValue([{ id: 1, label: "Jamie" }]),
    createJob: vi.fn().mockResolvedValue({ jobId: 42 }),
    findJobByUrl: vi.fn().mockResolvedValue(null),
    updateResume: vi.fn().mockResolvedValue({ success: true }),
    saveAtsAnalysis: vi.fn().mockResolvedValue({ success: true }),
    updateCoverLetter: vi.fn().mockResolvedValue({ success: true }),
    ...overrides,
  } as unknown as McpDeps;
}

describe("submitTool — add_job draft chain", () => {
  it("walks parse_job -> analyze_document -> generate_tailored_resume -> generate_cover_letter via a single draftId, creating the job only at the end", async () => {
    const deps = makeDeps();

    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    expect(step1.ok).toBe(true);
    if (!step1.ok) throw new Error("unreachable");
    expect(step1.jobId).toBeNull();
    expect(step1.draftId).toBeDefined();
    expect(step1.next).toBe("analyze_document");
    expect(step1.nextPrompt).toBeDefined();
    const draftId = step1.draftId!;
    expect(getDraft(draftId)?.jobDetails).toEqual(jobDetails);

    const step2 = await submitTool(deps, {
      purpose: "analyze_document",
      draftId,
      result: documentAnalysis,
    });
    expect(step2.ok).toBe(true);
    if (!step2.ok) throw new Error("unreachable");
    expect(step2.jobId).toBeNull();
    expect(step2.next).toBe("generate_tailored_resume");
    expect(deps.saveAtsAnalysis).not.toHaveBeenCalled();
    expect(getDraft(draftId)?.atsAnalysis?.summary).toBe(
      documentAnalysis.summary
    );
    // Every submitted finding is re-stamped to source: "llm" even in the
    // add_job phase, where there's no resume yet to lint against.
    expect(
      getDraft(draftId)?.atsAnalysis?.findings.every(
        (finding) => finding.source === "llm"
      )
    ).toBe(true);

    const step3 = await submitTool(deps, {
      purpose: "generate_tailored_resume",
      draftId,
      result: { summary: "Tailored summary." },
    });
    expect(step3.ok).toBe(true);
    if (!step3.ok) throw new Error("unreachable");
    expect(step3.jobId).toBeNull();
    expect(step3.next).toBe("generate_cover_letter");
    expect(deps.updateResume).not.toHaveBeenCalled();
    expect(getDraft(draftId)?.tailoredResume?.summary).toBe(
      "Tailored summary."
    );

    const step4 = await submitTool(deps, {
      purpose: "generate_cover_letter",
      draftId,
      result: "<p>Cover letter.</p>",
    });
    expect(step4.ok).toBe(true);
    if (!step4.ok) throw new Error("unreachable");
    expect(step4.jobId).toBe(42);
    expect(step4.next).toBeNull();
    expect(step4.nextPrompt).toBeUndefined();

    expect(deps.createJob).toHaveBeenCalledTimes(1);
    const created = (deps.createJob as ReturnType<typeof vi.fn>).mock
      .calls[0][0];
    expect(created.jobDetails).toEqual(jobDetails);
    expect(created.tailoredResume.summary).toBe("Tailored summary.");
    expect(created.coverLetterText).toBe("<p>Cover letter.</p>");
    expect(created.atsAnalysis.summary).toBe(documentAnalysis.summary);
    expect(created.profileId).toBe(1);

    // Draft is cleared once the job is actually created.
    expect(getDraft(draftId)).toBeNull();
  });

  it("includes a hint reminding the caller to reuse draftId on every draft-phase response", async () => {
    const deps = makeDeps();

    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!step1.ok) throw new Error("unreachable");
    expect(step1.hint).toContain(step1.draftId!);
    expect(step1.hint).toMatch(/not carried automatically/);
  });

  it("errors clearly instead of silently dropping data when draftId doesn't resolve to anything", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      draftId: "not-a-real-draft-id",
      result: documentAnalysis,
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/was not found/);
    expect(result.errors[0]).toMatch(/not-a-real-draft-id/);
  });

  it("still honors an explicit input.* override over the draft (back-compat)", async () => {
    const deps = makeDeps();

    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!step1.ok) throw new Error("unreachable");
    const draftId = step1.draftId!;

    const overrideJobDetails = {
      ...jobDetails,
      job: { ...jobDetails.job, job_title: "Overridden Title" },
    };
    const overrideResume = makeResume({ summary: "Override resume." });

    const step4 = await submitTool(deps, {
      purpose: "generate_cover_letter",
      draftId,
      result: "<p>Letter.</p>",
      input: { jobDetails: overrideJobDetails, tailoredResume: overrideResume },
    });
    expect(step4.ok).toBe(true);

    const created = (deps.createJob as ReturnType<typeof vi.fn>).mock
      .calls[0][0];
    expect(created.jobDetails.job.job_title).toBe("Overridden Title");
    expect(created.tailoredResume.summary).toBe("Override resume.");
  });
});

describe("submitTool — client-stringified result", () => {
  it("unwraps a JSON-stringified object result instead of failing with 'Expected object, received string'", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      result: JSON.stringify(documentAnalysis),
    });

    expect(result.ok).toBe(true);
  });

  it("still treats a real string result as a string for generate_cover_letter (no double-unwrap)", async () => {
    const deps = makeDeps({
      getJob: vi.fn().mockResolvedValue({ id: 1, profileId: 1 }),
      getCoverLetterByJobId: vi.fn().mockResolvedValue({
        customizations: { ...DEFAULT_CUSTOMIZATION, id: 1 },
      }),
    });

    const result = await submitTool(deps, {
      purpose: "generate_cover_letter",
      jobId: 1,
      result: "<p>Not JSON, just HTML.</p>",
    });

    expect(result.ok).toBe(true);
    expect(deps.updateCoverLetter).toHaveBeenCalledWith(
      1,
      "<p>Not JSON, just HTML.</p>",
      expect.anything()
    );
  });

  it("leaves a genuinely malformed string result as-is, surfacing the real schema error", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      result: "not json at all",
    });

    expect(result.ok).toBe(false);
  });

  it("gives a transport-truncation hint (not the generic 'expected object' message) for malformed non-JSON string input", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      result: "{ this is not valid json and looks truncated",
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/truncated or malformed in transit/);
  });
});

describe("get_prompt — humanize_content requires input.userInput", () => {
  it("throws a clear error instead of silently rendering an empty CONTENT block", async () => {
    const deps = makeDeps();

    await expect(
      getPromptTool(deps, { purpose: "humanize_content" })
    ).rejects.toThrow(/requires input.userInput/);
  });

  it("succeeds and inlines the text once input.userInput is supplied", async () => {
    const deps = makeDeps();

    const result = await getPromptTool(deps, {
      purpose: "humanize_content",
      input: { userInput: "Successfully leveraged Go to build a queue." },
    });

    expect(result.userPrompt).toContain(
      "Successfully leveraged Go to build a queue."
    );
  });
});

describe("submitTool — validation and guards", () => {
  it("returns { ok: false, errors } for a schema failure and writes nothing", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      result: { not: "valid" },
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors.length).toBeGreaterThan(0);
    expect(deps.saveAtsAnalysis).not.toHaveBeenCalled();
  });

  const existingJob = () =>
    makeDeps({
      getJob: vi.fn().mockResolvedValue({ id: 1, profileId: 1 }),
      getResumeByJobId: vi.fn().mockResolvedValue({
        id: 1,
        contentJson: makeResume(),
        customizations: { ...DEFAULT_CUSTOMIZATION, id: 1 },
        atsAnalysis: null,
      }),
    });

  it("applies tailoring changes to the base profile, reads missing keys as unchanged, and reports what it skipped", async () => {
    const deps = existingJob();

    const result = await submitTool(deps, {
      purpose: "generate_tailored_resume",
      jobId: 1,
      result: {
        experience: [{ index: 0, achievements: ["Cut latency 40%."] }],
        drop: { experience: [0] },
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.guardChanges).toEqual(["not applied: drop experience[0]"]);
    const saved = (deps.updateResume as ReturnType<typeof vi.fn>).mock
      .calls[0][1] as ResumeJSON;
    expect(saved.experience).toEqual([
      { ...makeResume().experience[0], achievements: ["Cut latency 40%."] },
    ]);
    expect(saved.summary).toBe(makeResume().summary);
  });

  it.each([
    ["a whole resume", makeResume({ summary: "Tailored." })],
    ["an unrelated object", { probe: true }],
  ])("rejects %s instead of tailoring changes", async (_name, submitted) => {
    const deps = existingJob();

    const result = await submitTool(deps, {
      purpose: "generate_tailored_resume",
      jobId: 1,
      result: submitted,
    });

    expect(result.ok).toBe(false);
    expect(deps.updateResume).not.toHaveBeenCalled();
  });

  it("rejects changes written against a different base profile than the one selected at submit", async () => {
    const deps = makeDeps({
      getProfileById: vi.fn(async (id: number | null) => ({
        ...makeResume({ summary: `Profile ${id ?? 1}` }),
        label: "Jamie",
      })) as unknown as McpDeps["getProfileById"],
    });
    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!step1.ok) throw new Error("unreachable");

    const result = await submitTool(deps, {
      purpose: "generate_tailored_resume",
      draftId: step1.draftId,
      result: { summary: "Tailored." },
      input: { profileId: 2 },
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/different version of the base profile/);
  });
});

describe("submitTool — generate_cover_letter edge cases", () => {
  it("rejects when jobId is given but no cover letter exists yet", async () => {
    const deps = makeDeps({
      getJob: vi.fn().mockResolvedValue({ id: 1, profileId: 1 }),
      getCoverLetterByJobId: vi.fn().mockRejectedValue(new Error("missing")),
    });

    const result = await submitTool(deps, {
      purpose: "generate_cover_letter",
      jobId: 1,
      result: "<p>Letter.</p>",
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/No cover letter exists yet/);
    expect(deps.updateCoverLetter).not.toHaveBeenCalled();
  });

  it("rejects job creation when multiple profiles exist and none was specified", async () => {
    const deps = makeDeps({
      getAllProfiles: vi.fn().mockResolvedValue([
        { id: 1, label: "Jamie" },
        { id: 2, label: "Alex" },
      ]),
    });

    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!step1.ok) throw new Error("unreachable");
    const draftId = step1.draftId!;

    await submitTool(deps, {
      purpose: "generate_tailored_resume",
      draftId,
      result: { summary: "Tailored summary." },
    });

    const result = await submitTool(deps, {
      purpose: "generate_cover_letter",
      draftId,
      result: "<p>Letter.</p>",
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/Multiple profiles exist/);
    expect(deps.createJob).not.toHaveBeenCalled();
  });

  it("auto-picks the single profile when exactly one exists", async () => {
    const deps = makeDeps();

    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!step1.ok) throw new Error("unreachable");
    const draftId = step1.draftId!;

    await submitTool(deps, {
      purpose: "generate_tailored_resume",
      draftId,
      result: { summary: "Tailored summary." },
    });

    const result = await submitTool(deps, {
      purpose: "generate_cover_letter",
      draftId,
      result: "<p>Letter.</p>",
    });

    expect(result.ok).toBe(true);
    const created = (deps.createJob as ReturnType<typeof vi.fn>).mock
      .calls[0][0];
    expect(created.profileId).toBe(1);
  });
});

describe("submitTool — bookmark flow", () => {
  it("creates a BOOKMARKED job from parse_job + input.bookmark/url, with no tailored resume, and stops (next: null)", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
      input: { bookmark: true, url: "https://example.com/jobs/1" },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.jobId).toBe(42);
    expect(result.next).toBeNull();
    expect(result.duplicate).toBeUndefined();

    expect(deps.createJob).toHaveBeenCalledTimes(1);
    const created = (deps.createJob as ReturnType<typeof vi.fn>).mock
      .calls[0][0];
    expect(created.jobDetails).toEqual(jobDetails);
    expect(created.tailoredResume).toBeUndefined();
    expect(created.status).toBe("BOOKMARKED");
    expect(created.url).toBe("https://example.com/jobs/1");
    expect(created.profileId).toBe(1);
  });

  it("returns the existing job as a duplicate instead of creating a second row for an already-bookmarked URL", async () => {
    const deps = makeDeps({
      findJobByUrl: vi.fn().mockResolvedValue({ id: 7 }),
    });

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
      input: { bookmark: true, url: "https://example.com/jobs/1" },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.jobId).toBe(7);
    expect(result.duplicate).toBe(true);
    expect(deps.createJob).not.toHaveBeenCalled();
  });

  it("rejects input.bookmark without input.url", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
      input: { bookmark: true },
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/requires input.url/);
    expect(deps.createJob).not.toHaveBeenCalled();
  });

  it("rejects bookmark job creation when multiple profiles exist and none was specified", async () => {
    const deps = makeDeps({
      getAllProfiles: vi.fn().mockResolvedValue([
        { id: 1, label: "Jamie" },
        { id: 2, label: "Alex" },
      ]),
    });

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
      input: { bookmark: true, url: "https://example.com/jobs/1" },
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(/Multiple profiles exist/);
    expect(deps.createJob).not.toHaveBeenCalled();
  });

  it("does not affect a normal (non-bookmark) parse_job submit — still drafts and returns next: analyze_document", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.jobId).toBeNull();
    expect(result.next).toBe("analyze_document");
    expect(deps.createJob).not.toHaveBeenCalled();
  });
});

describe("submitTool — analyze_document (document_fix persistence + guard)", () => {
  it("guards the submitted findings (re-stamp + lint merge) before persisting via saveAtsAnalysis, and returns only the lint findings", async () => {
    const deps = makeDeps({
      getJob: vi
        .fn()
        .mockResolvedValue({ id: 1, profileId: 1, details: jobDetails }),
      getResumeByJobId: vi.fn().mockResolvedValue({
        id: 1,
        contentJson: makeResume({
          summary: "Backend  engineer with double spacing.",
        }),
        customizations: { ...DEFAULT_CUSTOMIZATION, id: 1 },
        atsAnalysis: null,
      }),
    });

    const submitted: DocumentAnalysisJSON = {
      v: 2,
      findings: [
        {
          // Same path + normalized original as the double-space defect
          // lintResume() will independently detect at "/summary" (see
          // lint.ts's DOUBLE_SPACE_RE, whose `original` is the matched
          // "  " itself, not the whole sentence) — this is what the guard's
          // dedupe key is keyed on.
          path: "/summary",
          original: "  ",
          suggestion: " ",
          kind: "correctness",
          severity: "warning",
          why: "Double space.",
          // Client tries to forge a lint source — must be re-stamped.
          source: "lint",
        },
      ],
      summary: "One correctness issue found.",
    };

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      jobId: 1,
      result: submitted,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.next).toBeNull();
    expect(deps.saveAtsAnalysis).toHaveBeenCalledTimes(1);

    const saved = (deps.saveAtsAnalysis as ReturnType<typeof vi.fn>).mock
      .calls[0][1] as DocumentAnalysisJSON;
    // The submitted finding collides with this server's own lintResume()
    // double-space finding — deduped down to the lint-produced instance,
    // which is the only one allowed to carry source: "lint".
    const spacingFindings = saved.findings.filter(
      (finding) => finding.kind === "correctness"
    );
    expect(spacingFindings).toHaveLength(1);
    expect(spacingFindings[0].source).toBe("lint");

    expect(result.lintFindings).toEqual(
      saved.findings.filter((finding) => finding.source === "lint")
    );
  });

  it("does not persist an add_job-phase (no resume yet) submission, but still re-stamps and carries it forward via the draft", async () => {
    const deps = makeDeps();

    const step1 = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!step1.ok) throw new Error("unreachable");
    const draftId = step1.draftId!;

    const spoofed: DocumentAnalysisJSON = {
      ...documentAnalysis,
      findings: documentAnalysis.findings.map((f) => ({
        ...f,
        source: "lint",
      })),
    };

    const result = await submitTool(deps, {
      purpose: "analyze_document",
      draftId,
      result: spoofed,
    });

    expect(result.ok).toBe(true);
    expect(deps.saveAtsAnalysis).not.toHaveBeenCalled();
    expect(
      getDraft(draftId)?.atsAnalysis?.findings.every((f) => f.source === "llm")
    ).toBe(true);
  });
});

describe("submitTool — analyze_fit", () => {
  it("returns { ok: true, next: null } for a schema-valid result, with nothing persisted", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_fit",
      result: fitCheck,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.next).toBeNull();
    expect(deps.updateResume).not.toHaveBeenCalled();
    expect(deps.saveAtsAnalysis).not.toHaveBeenCalled();
  });

  it("returns { ok: false, errors } when strengths is empty (violates .min(1))", async () => {
    const deps = makeDeps();

    const result = await submitTool(deps, {
      purpose: "analyze_fit",
      result: { ...fitCheck, strengths: [] },
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it("returns { ok: false, errors } for an out-of-enum gap_type (superseded by the v: 2 3-value enum)", async () => {
    const deps = makeDeps();

    const invalid = {
      ...fitCheck,
      gaps: [{ ...fitCheck.gaps[0], gap_type: "understated" }],
    };

    const result = await submitTool(deps, {
      purpose: "analyze_fit",
      result: invalid,
    });

    expect(result.ok).toBe(false);
  });

  it("returns { ok: false, errors } for a blob missing the v: 2 literal", async () => {
    const deps = makeDeps();

    const withoutVersion: Partial<FitCheckJSON> = { ...fitCheck };
    delete withoutVersion.v;

    const result = await submitTool(deps, {
      purpose: "analyze_fit",
      result: withoutVersion,
    });

    expect(result.ok).toBe(false);
  });
});

describe("submitTool — nextPrompt", () => {
  it("includes nextPrompt only when next is non-null", async () => {
    const deps = makeDeps();

    const withNext = await submitTool(deps, {
      purpose: "parse_job",
      result: jobDetails,
    });
    if (!withNext.ok) throw new Error("unreachable");
    expect(withNext.next).not.toBeNull();
    expect(withNext.nextPrompt).toBeDefined();
    expect(withNext.nextPrompt?.systemPrompt).toBeTruthy();

    const terminal = await submitTool(deps, {
      purpose: "humanize_content",
      result: { rewritten: "Rewritten text.", changes: [] },
    });
    if (!terminal.ok) throw new Error("unreachable");
    expect(terminal.next).toBeNull();
    expect(terminal.nextPrompt).toBeUndefined();
  });
});

describe("parse_job — the host never sends the posting back", () => {
  const url = "https://example.com/jobs/1";
  const posting = `We are hiring a Staff Backend Engineer. ${"You will own payments and work with Kafka. ".repeat(10)}Apply with your resume today please.`;
  const extraction: JobExtractionJSON = {
    job_title: "Staff Backend Engineer",
    seniority_level: "Staff",
    employment_type: "",
    workplace_type: "Remote",
    company_name: "Nimbus Systems",
    company_industry: "",
    company_description: "",
    city: "",
    state_or_region: "",
    country: "",
    responsibilities: ["Own payments"],
    must_have_skills: ["Kafka"],
    nice_to_have_skills: [],
    soft_skills: [],
    language_requirements: [],
    required_experience_years: null,
    benefits: [],
    recruiter_name: "",
    recruiter_role: "",
    contact_email: "",
    contact_phone: "",
    description_start: "We are hiring a Staff Backend Engineer",
    description_end: "Apply with your resume today please",
  };
  const fetching = () =>
    makeDeps({
      fetchJobDescription: vi.fn().mockResolvedValue({
        success: true,
        content: `Menu\n${posting}\nFooter`,
      }),
    });
  const createdJob = (deps: McpDeps) =>
    (deps.createJob as ReturnType<typeof vi.fn>).mock.calls[0][0];

  it("fetches input.url, then bookmarks from the draft without the host sending the posting back", async () => {
    const deps = fetching();

    const prompt = await getPromptTool(deps, {
      purpose: "parse_job",
      input: { url },
    });
    expect(prompt.userPrompt).toContain(posting);

    const result = await submitTool(deps, {
      purpose: "parse_job",
      draftId: prompt.draftId,
      result: extraction,
      input: { bookmark: true },
    });

    expect(result.ok).toBe(true);
    expect(deps.fetchJobDescription).toHaveBeenCalledTimes(1);
    expect(createdJob(deps).url).toBe(url);
    expect(createdJob(deps).jobDetails.raw_description).toBe(posting);
    expect(createdJob(deps).jobDetails.job.employment_type).toBeNull();
  });

  it("doesn't repeat pasted text in the prompt, but still saves it", async () => {
    const deps = makeDeps();

    const prompt = await getPromptTool(deps, {
      purpose: "parse_job",
      input: { jobDescription: posting },
    });
    expect(prompt.userPrompt).not.toContain("own payments");
    expect(prompt.userPrompt).toMatch(/already have in this conversation/);

    const result = await submitTool(deps, {
      purpose: "parse_job",
      draftId: prompt.draftId,
      result: extraction,
    });
    expect(result.ok).toBe(true);
    expect(getDraft(prompt.draftId)?.jobDetails?.raw_description).toBe(posting);
  });

  it("re-fetches the url when an older host submits without a draftId", async () => {
    const deps = fetching();

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: extraction,
      input: { bookmark: true, url },
    });

    expect(result.ok).toBe(true);
    expect(createdJob(deps).jobDetails.raw_description).toBe(posting);
  });

  it("says what to pass when the posting isn't available at all", async () => {
    const result = await submitTool(makeDeps(), {
      purpose: "parse_job",
      result: extraction,
    });

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("unreachable");
    expect(result.errors[0]).toMatch(
      /draftId.*input\.url.*input\.jobDescription/
    );
  });

  it("surfaces a failed fetch instead of returning an empty prompt", async () => {
    const deps = makeDeps({
      fetchJobDescription: vi
        .fn()
        .mockResolvedValue({ success: false, error: "HTTP 403" }),
    });

    await expect(
      getPromptTool(deps, { purpose: "parse_job", input: { url } })
    ).rejects.toThrow(/HTTP 403.*paste the posting/);
  });
});

describe("response size", () => {
  it("lists the newest 25 jobs with a total, and narrows by query and limit", async () => {
    const all = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      role: i === 29 ? "Data Engineer" : "Backend Engineer",
      company: { name: `Company ${i}` },
      status: "APPLIED",
      createdAt: new Date(0),
    }));
    const deps = makeDeps({ getAllJob: vi.fn().mockResolvedValue(all) });

    const page = await listJobsTool(deps);
    expect(page.total).toBe(30);
    expect(page.jobs).toHaveLength(25);

    const found = await listJobsTool(deps, { query: "data" });
    expect(found.jobs.map((job) => job.jobId)).toEqual([29]);
    expect((await listJobsTool(deps, { limit: 2 })).jobs).toHaveLength(2);
  });

  it("returns the job as compact text in get_job_state", async () => {
    const deps = makeDeps({
      getJob: vi.fn().mockResolvedValue({
        id: 1,
        role: "Staff Backend Engineer",
        status: "APPLIED",
        company: { name: "Nimbus Systems" },
        details: jobDetails,
      }),
    });

    const state = await getJobStateTool(deps, { jobId: 1 });
    expect(state.jobDetails).toContain("Staff Backend Engineer");
    expect(state.jobDetails).toContain("own payments");
  });

  it("never lets a photo through, wherever it sits in the payload", () => {
    const photo = "data:image/png;base64,AAAA";
    const { text } = toToolResult({
      rejected: [{ op: { path: "/header/photoDataUrl", value: photo } }],
      changes: [{ path: "/header", after: { photoDataUrl: photo } }],
    }).content[0];

    expect(text).not.toContain("base64");
    expect(text.match(/\[photo\]/g)).toHaveLength(2);
  });
});
