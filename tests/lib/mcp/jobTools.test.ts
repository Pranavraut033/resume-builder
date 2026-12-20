// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { inspectPdf } from "@/mcp/render";
import {
  exportPdfTool,
  findDuplicateJob,
  getJobStateTool,
  getJobTool,
  listJobsTool,
  McpDeps,
  setCoverLetterTool,
  setCustomizationTool,
  submitTool,
  updateJobTool,
} from "@/mcp/server";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { JobExtractionJSON } from "@/types/jobExtraction";
import { ResumeJSON } from "@/types/resume";

const resume = {
  header: { name: "Jamie Rivera", email: "jamie@example.com" },
  summary: "Backend engineer. ".repeat(20).trim(),
  experience: [],
  projects: [],
  skills: [],
  education: [],
  certifications: [],
} as unknown as ResumeJSON;

const customization = { ...DEFAULT_CUSTOMIZATION, id: 5 };
const rendered = {
  bytes: new Uint8Array([37, 80, 68, 70]),
  pages: 2,
  fontFallback: false,
};
const job = {
  id: 1,
  role: "Staff Engineer",
  status: "APPLIED",
  company: { name: "Acme Inc" },
  details: undefined,
  url: "https://example.com/jobs/1",
  notes: "call Monday",
};
const saved = new Date("2026-01-01T10:00:00.000Z");

function makeDeps(overrides: Partial<McpDeps> = {}): McpDeps {
  return {
    getJob: vi.fn().mockResolvedValue(job),
    getResumeByJobId: vi.fn().mockResolvedValue({
      contentJson: resume,
      customizations: customization,
      atsAnalysis: null,
      fitCheck: null,
    }),
    getCoverLetterByJobId: vi.fn().mockResolvedValue({
      contentText: "",
      updatedAt: saved,
      customizations: customization,
    }),
    getAllJob: vi.fn().mockResolvedValue([]),
    getAllProfiles: vi.fn().mockResolvedValue([{ id: 1, label: "Jamie" }]),
    getProfileById: vi.fn().mockResolvedValue({ ...resume, label: "Jamie" }),
    createJob: vi.fn().mockResolvedValue({ jobId: 42 }),
    findJobByUrl: vi.fn().mockResolvedValue(null),
    updateCoverLetter: vi.fn().mockResolvedValue({ success: true }),
    updateJobStatus: vi.fn().mockResolvedValue({ success: true }),
    updateJobNotes: vi.fn().mockResolvedValue({ success: true }),
    setJobHidden: vi.fn().mockResolvedValue({ success: true }),
    deleteJob: vi.fn().mockResolvedValue({ success: true }),
    saveCustomization: vi.fn(async (c: unknown) => c),
    renderResumePdf: vi.fn().mockResolvedValue(rendered),
    renderCoverLetterPdf: vi.fn().mockResolvedValue(rendered),
    fs: {
      homedir: () => "/home/jamie",
      mkdir: vi.fn().mockResolvedValue(undefined),
      writeNew: vi.fn().mockResolvedValue(true),
    },
    ...overrides,
  } as unknown as McpDeps;
}

const letter = (contentText: string, updatedAt = saved) => ({
  getCoverLetterByJobId: vi.fn().mockResolvedValue({
    contentText,
    updatedAt,
    customizations: customization,
  }),
});

describe("set_cover_letter", () => {
  it("saves when no letter exists yet", async () => {
    const deps = makeDeps(letter(""));

    const result = await setCoverLetterTool(deps, { jobId: 1, content: "Hi" });

    expect(result).toMatchObject({ ok: true });
    expect(deps.updateCoverLetter).toHaveBeenCalledWith(1, "Hi", customization);
  });

  it("refuses to replace an existing letter when baseUpdatedAt is missing or stale", async () => {
    const deps = makeDeps(letter("Old letter"));

    const missing = await setCoverLetterTool(deps, {
      jobId: 1,
      content: "New",
    });
    const stale = await setCoverLetterTool(deps, {
      jobId: 1,
      content: "New",
      baseUpdatedAt: "2025-12-31T00:00:00.000Z",
    });

    for (const result of [missing, stale]) {
      expect(result).toHaveProperty("error");
      expect((result as { error: string }).error).toMatch(/get_cover_letter/);
      expect((result as { error: string }).error).toMatch(/overwrite: true/);
    }
    expect(deps.updateCoverLetter).not.toHaveBeenCalled();
  });

  it("replaces an existing letter with overwrite: true or a matching baseUpdatedAt", async () => {
    const deps = makeDeps(letter("Old letter"));

    await setCoverLetterTool(deps, { jobId: 1, content: "A", overwrite: true });
    await setCoverLetterTool(deps, {
      jobId: 1,
      content: "B",
      baseUpdatedAt: saved.toISOString(),
    });

    expect(deps.updateCoverLetter).toHaveBeenCalledTimes(2);
  });
});

describe("update_job", () => {
  it("does not delete without confirm, and says what would go", async () => {
    const deps = makeDeps();

    const result = await updateJobTool(deps, { jobId: 1, delete: true });

    expect(deps.deleteJob).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      error: expect.stringContaining("confirm: true"),
      wouldDelete: { jobId: 1, company: "Acme Inc", hasResume: true },
    });
  });

  it("deletes with delete + confirm, and validates status", async () => {
    const deps = makeDeps();

    await updateJobTool(deps, { jobId: 1, delete: true, confirm: true });
    const bad = await updateJobTool(deps, { jobId: 1, status: "ghosted" });
    await updateJobTool(deps, { jobId: 1, status: "interview" });

    expect(deps.deleteJob).toHaveBeenCalledWith(1);
    expect(bad).toHaveProperty("error");
    expect(deps.updateJobStatus).toHaveBeenCalledTimes(1);
    expect(deps.updateJobStatus).toHaveBeenCalledWith(1, "INTERVIEW");
  });
});

describe("duplicate warning", () => {
  const existing = { id: 9, status: "APPLIED", createdAt: saved };

  it("matches by URL", async () => {
    const deps = makeDeps({
      findJobByUrl: vi.fn().mockResolvedValue(existing),
    });

    expect(
      await findDuplicateJob(deps, { url: "u", company: "X", role: "Y" })
    ).toEqual({ jobId: 9, status: "APPLIED", createdAt: saved });
  });

  it("matches by company + role, ignoring case and whitespace", async () => {
    const deps = makeDeps({
      getAllJob: vi.fn().mockResolvedValue([
        {
          ...existing,
          role: "Staff Engineer",
          company: { name: "Acme Inc" },
        },
      ]),
    });

    expect(
      await findDuplicateJob(deps, {
        company: "  ACME inc ",
        role: "staff engineer",
      })
    ).toMatchObject({ jobId: 9 });
  });

  it("returns nothing when neither matches", async () => {
    const deps = makeDeps({
      getAllJob: vi
        .fn()
        .mockResolvedValue([
          { ...existing, role: "Designer", company: { name: "Acme Inc" } },
        ]),
    });

    expect(
      await findDuplicateJob(deps, { company: "Acme Inc", role: "Engineer" })
    ).toBeUndefined();
  });

  it("is reported by submit but does not stop the job being created", async () => {
    const extraction = {
      job_title: "Staff Engineer",
      seniority_level: "",
      employment_type: "",
      workplace_type: "",
      company_name: "Acme Inc",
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
    } satisfies JobExtractionJSON;
    const deps = makeDeps({
      getAllJob: vi.fn().mockResolvedValue([
        {
          ...existing,
          role: "staff engineer",
          company: { name: "acme inc" },
        },
      ]),
    });

    const result = await submitTool(deps, {
      purpose: "parse_job",
      result: extraction,
      input: {
        bookmark: true,
        url: "https://example.com/jobs/2",
        jobDescription: "We are hiring a Staff Engineer. Apply today",
      },
    });

    expect(result).toMatchObject({
      ok: true,
      jobId: 42,
      duplicateOf: { jobId: 9, status: "APPLIED" },
    });
    expect(deps.createJob).toHaveBeenCalledTimes(1);
  });
});

describe("set_customization", () => {
  it("rejects an unknown template and saves nothing", async () => {
    const deps = makeDeps();

    const result = await setCustomizationTool(deps, {
      jobId: 1,
      changes: { template: "no-such-template" },
    });

    expect(result).toHaveProperty("error");
    expect(deps.saveCustomization).not.toHaveBeenCalled();
  });

  it("merges changes into the saved row and returns a fresh pageFit", async () => {
    const deps = makeDeps();

    const result = await setCustomizationTool(deps, {
      jobId: 1,
      changes: { fontSize: "large" },
    });

    expect(deps.saveCustomization).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 5,
        fontSize: "large",
        template: customization.template,
        fontFamily: customization.fontFamily,
      })
    );
    expect(result).toMatchObject({
      ok: true,
      customization: { fontSize: "large", template: customization.template },
      pageFit: { pages: 2, fitsOnePage: false, fontFallback: false },
    });
  });
});

describe("export_pdf", () => {
  beforeEach(() => {
    delete process.env.UDAAN_EXPORT_DIR;
  });

  it("refuses a directory outside the home folder, or a relative one", async () => {
    const deps = makeDeps();

    for (const directory of ["/etc", "/home/jamie/../root", "Downloads"]) {
      const result = await exportPdfTool(deps, {
        jobId: 1,
        document: "resume",
        directory,
      });
      expect(result).toHaveProperty("error");
    }
    expect(deps.fs.writeNew).not.toHaveBeenCalled();
  });

  it("writes <Company>-<Role>-resume.pdf to ~/Downloads/Udaan by default", async () => {
    const deps = makeDeps();

    const result = await exportPdfTool(deps, { jobId: 1, document: "resume" });

    expect(result).toEqual({
      path: "/home/jamie/Downloads/Udaan/Acme-Inc-Staff-Engineer-resume.pdf",
      pages: 2,
      fontFallback: false,
    });
  });

  it("never overwrites: a taken name gets -2, -3", async () => {
    const writeNew = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const deps = makeDeps({
      fs: { homedir: () => "/home/jamie", mkdir: vi.fn(), writeNew },
    });

    const result = await exportPdfTool(deps, {
      jobId: 1,
      document: "resume",
      directory: "/home/jamie/out",
    });

    expect(result).toMatchObject({
      path: "/home/jamie/out/Acme-Inc-Staff-Engineer-resume-3.pdf",
    });
  });

  it("says so when there is no cover letter to export", async () => {
    const result = await exportPdfTool(makeDeps(letter("")), {
      jobId: 1,
      document: "cover_letter",
    });

    expect(result).toHaveProperty("error");
  });
});

describe("get_job / get_job_state", () => {
  it("get_job_state is the same handler and returns the same result", async () => {
    const deps = makeDeps();

    expect(getJobStateTool).toBe(getJobTool);
    expect(await getJobStateTool(deps, { jobId: 1 })).toEqual(
      await getJobTool(deps, { jobId: 1 })
    );
  });

  it("reports status, url, notes and pageFit", async () => {
    const result = await getJobTool(makeDeps(), { jobId: 1 });

    expect(result).toMatchObject({
      status: "APPLIED",
      url: job.url,
      notes: "call Monday",
      pageFit: { pages: 2, fitsOnePage: false, fontFallback: false },
    });
  });

  it("gives pageFit: null and the reason when rendering fails", async () => {
    const deps = makeDeps({
      renderResumePdf: vi.fn().mockRejectedValue(new Error("no DOM")),
    });

    expect(await getJobTool(deps, { jobId: 1 })).toMatchObject({
      pageFit: null,
      pageFitError: "no DOM",
    });
  });

  it("cuts text at 160 characters unless full: true", async () => {
    const deps = makeDeps();
    const summary = (r: Awaited<ReturnType<typeof getJobTool>>) =>
      r.resume?.pathLines
        .split("\n")
        .find((line) => line.startsWith("/summary"));

    expect(summary(await getJobTool(deps, { jobId: 1 }))).toContain("…");
    expect(
      summary(await getJobTool(deps, { jobId: 1, full: true }))
    ).not.toContain("…");
  });
});

describe("list_jobs", () => {
  const row = (id: number, status: string) => ({
    id,
    status,
    role: "Engineer",
    company: { name: "Acme" },
    url: null,
    createdAt: saved,
    updatedAt: saved,
    hiddenAt: null,
    resumeId: id,
    coverLetterId: null,
  });
  const deps = makeDeps({
    getAllJob: vi
      .fn()
      .mockResolvedValue([row(1, "Draft"), row(2, "BOOKMARKED")]),
  });

  it("leaves bookmarks out unless asked, and filters status case-insensitively", async () => {
    expect((await listJobsTool(deps)).jobs.map((j) => j.id)).toEqual([1]);
    expect(
      (await listJobsTool(deps, { includeBookmarks: true })).jobs
    ).toHaveLength(2);
    expect(
      (await listJobsTool(deps, { status: "draft" })).jobs.map((j) => j.id)
    ).toEqual([1]);
    expect(
      (await listJobsTool(deps, { status: "bookmarked" })).jobs.map((j) => j.id)
    ).toEqual([2]);
  });
});

describe("inspectPdf", () => {
  const pdf = (body: string) => new TextEncoder().encode(body);

  it("counts /Type /Page objects and not the /Pages tree", () => {
    const bytes = pdf(
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
        "2 0 obj\n<< /Type /Pages /Count 2 >>\nendobj\n" +
        "3 0 obj\n<< /Type /Page\n/Parent 2 0 R >>\nendobj\n" +
        "4 0 obj\n<< /Type /Page /Parent 2 0 R >>\nendobj\n"
    );

    expect(inspectPdf(bytes, "Helvetica").pages).toBe(2);
  });

  it("flags a fallback only when another family was asked for and none is embedded", () => {
    const helvetica = pdf("<< /Type /Font /BaseFont /Helvetica >>");
    const inter = pdf("<< /Type /Font /BaseFont /ABCDEF+Inter-Regular >>");

    expect(inspectPdf(helvetica, "Inter").fontFallback).toBe(true);
    expect(inspectPdf(inter, "Inter").fontFallback).toBe(false);
    expect(inspectPdf(helvetica, "Helvetica").fontFallback).toBe(false);
  });
});
