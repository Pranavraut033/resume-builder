import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { DocumentAnalysisJSON } from "@/types/documentAnalysis";
import { FitCheckJSON } from "@/types/fitCheck";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

// A dedicated on-disk SQLite file for this test suite, kept separate from the
// dev/app database so we never touch real user data. Must be set before any
// module that reads process.env.DATABASE_URL (src/lib/prisma.ts) is imported.
const REPO_ROOT = path.join(__dirname, "../../..");
const TEST_DB_PATH = path.join(REPO_ROOT, ".vitest-job-test.db");
process.env.DATABASE_URL = `file:${TEST_DB_PATH}`;

function cleanupDbFiles() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const p = TEST_DB_PATH + suffix;
    if (fs.existsSync(p)) fs.rmSync(p);
  }
}

let prisma: typeof import("@/lib/prisma").prisma;
let createJob: typeof import("./job").createJob;
let attachGeneratedMaterials: typeof import("./job").attachGeneratedMaterials;
let getJob: typeof import("./job").getJob;
let getResumeByJobId: typeof import("./job").getResumeByJobId;
let getCoverLetterByJobId: typeof import("./job").getCoverLetterByJobId;
let saveFitCheck: typeof import("./job").saveFitCheck;
let saveFitCheckForJob: typeof import("./job").saveFitCheckForJob;
let getAllJob: typeof import("./job").getAllJob;
let deleteBookmarksOlderThan: typeof import("./job").deleteBookmarksOlderThan;
let setDefaultCustomization: typeof import("./job").setDefaultCustomization;
let updateOrCreateCustomization: typeof import("./job").updateOrCreateCustomization;
let updateJobReaderPersona: typeof import("./job").updateJobReaderPersona;

beforeAll(async () => {
  cleanupDbFiles();
  execSync("npx prisma db push --accept-data-loss", {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_URL: `file:${TEST_DB_PATH}` },
    stdio: "pipe",
  });

  ({ prisma } = await import("@/lib/prisma"));
  ({
    createJob,
    attachGeneratedMaterials,
    getJob,
    getResumeByJobId,
    getCoverLetterByJobId,
    saveFitCheck,
    saveFitCheckForJob,
    getAllJob,
    deleteBookmarksOlderThan,
    setDefaultCustomization,
    updateOrCreateCustomization,
    updateJobReaderPersona,
  } = await import("./job"));
}, 60_000);

afterAll(async () => {
  await prisma.$disconnect();
  cleanupDbFiles();
});

async function wipeAllTables() {
  await prisma.resumeSnapshot.deleteMany();
  await prisma.job.deleteMany();
  await prisma.coverLetter.deleteMany();
  await prisma.resume.deleteMany();
  await prisma.aTSAnalysis.deleteMany();
  await prisma.fitCheck.deleteMany();
  await prisma.customization.deleteMany();
  await prisma.contact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.profile.deleteMany();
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

const atsAnalysis: DocumentAnalysisJSON = {
  v: 2,
  findings: [
    {
      path: "/experience/0/achievements/0",
      original: "Cut checkout latency 40%.",
      suggestion: "Cut checkout latency 40% via Kafka-backed caching.",
      kind: "keyword",
      severity: "suggestion",
      why: "Missing the primary technology keyword from the job description.",
      source: "llm",
    },
  ],
  summary: "Strong coverage.",
};

const fitCheck: FitCheckJSON = {
  v: 3,
  fit_level: "stretch",
  first_impression: "Good match on page one.",
};

describe("attachGeneratedMaterials", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  it("attaches resume/cover letter/ATS analysis to a bookmark and flips status to DRAFT", async () => {
    const { jobId } = await createJob({ jobDetails, status: "BOOKMARKED" });

    const bookmarked = await getJob(jobId);
    expect(bookmarked.status).toBe("BOOKMARKED");

    const result = await attachGeneratedMaterials(jobId, {
      tailoredResume: makeResume(),
      coverLetterText: "some text",
      atsAnalysis,
      status: "DRAFT",
    });

    expect(result).toEqual({ success: true });

    const updated = await getJob(jobId);
    expect(updated.status).toBe("DRAFT");

    const resume = await getResumeByJobId(jobId);
    expect(resume.contentJson.header.name).toBe("Jamie Rivera");

    const coverLetter = await getCoverLetterByJobId(jobId);
    expect(coverLetter.contentText).toBe("some text");
  });
});

describe("updateJobReaderPersona", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  const persona = {
    role: "hr_screener" as const,
    seniority: "HR generalist",
    scansFor: ["Deutsch C1"],
    putOffBy: [],
    tone: "formal" as const,
    language: "de" as const,
    evidence: [],
  };

  it("changes only readerPersona and can clear it", async () => {
    const { jobId } = await createJob({ jobDetails, status: "BOOKMARKED" });
    const before = await getJob(jobId);

    await updateJobReaderPersona(jobId, persona);
    const after = await getJob(jobId);
    expect(after.details.readerPersona).toEqual(persona);
    expect({ ...after.details, readerPersona: undefined }).toEqual({
      ...before.details,
      readerPersona: undefined,
    });
    expect(after.status).toBe(before.status);

    await updateJobReaderPersona(jobId, null);
    expect((await getJob(jobId)).details.readerPersona).toBeNull();
  });

  it("rejects an invalid role and writes nothing", async () => {
    const { jobId } = await createJob({ jobDetails, status: "BOOKMARKED" });
    await updateJobReaderPersona(jobId, persona);

    await expect(
      updateJobReaderPersona(jobId, {
        ...persona,
        role: "ceo",
      } as unknown as typeof persona)
    ).rejects.toThrow();
    expect((await getJob(jobId)).details.readerPersona).toEqual(persona);
  });
});

describe("default customization", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  const look = {
    template: "tech-sidebar",
    pageFormat: "letter",
    fontSize: "large",
    fontFamily: "Lora",
    lineHeight: "small",
    colors: "#111111,#222222,#333333,#444444,#555555",
    marginSize: "wide",
    background: "none",
    dateFormat: "locale",
    themeJson: null,
    fitToPage: true,
    coverLetterTemplate: null,
  };

  it("new jobs start with the default look and isDefault false", async () => {
    await setDefaultCustomization(look);
    const { jobId } = await createJob({
      jobDetails,
      tailoredResume: makeResume(),
      coverLetterText: "hi",
    });

    const rows = [
      (await getResumeByJobId(jobId)).customizations,
      (await getCoverLetterByJobId(jobId)).customizations,
    ];
    for (const row of rows) {
      expect(row).toMatchObject(look);
      expect(row.isDefault).toBe(false);
    }
  });

  it("calling setDefaultCustomization twice leaves one isDefault row with the latest values", async () => {
    await setDefaultCustomization(look);
    await setDefaultCustomization({ ...look, fontFamily: "Inter" });

    const defaults = await prisma.customization.findMany({
      where: { isDefault: true },
    });
    expect(defaults).toHaveLength(1);
    expect(defaults[0].fontFamily).toBe("Inter");
  });

  it("updateOrCreateCustomization cannot set isDefault", async () => {
    const { jobId } = await createJob({
      jobDetails,
      tailoredResume: makeResume(),
    });
    const { customizations } = await getResumeByJobId(jobId);

    await updateOrCreateCustomization({ ...customizations, isDefault: true });

    expect(
      await prisma.customization.count({ where: { isDefault: true } })
    ).toBe(0);
  });

  it("updateOrCreateCustomization adds no resume snapshot", async () => {
    const { jobId } = await createJob({
      jobDetails,
      tailoredResume: makeResume(),
    });
    const { customizations } = await getResumeByJobId(jobId);

    await updateOrCreateCustomization({ ...customizations, fontSize: "small" });

    expect(await prisma.resumeSnapshot.count()).toBe(0);
    expect(
      (
        await prisma.customization.findUniqueOrThrow({
          where: { id: customizations.id },
        })
      ).fontSize
    ).toBe("small");
  });
});

describe("getResumeByJobId — stale analysis blob", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  it("falls back to atsAnalysis: null instead of throwing when the stored blob predates v: 2", async () => {
    // Regression: getResumeByJobId used a throwing DocumentAnalysisSchema.parse
    // with no try/catch, unlike getJob()'s baseProfileAnalysis right above it
    // in this file. A single stale (pre-v:2) row made the ENTIRE job-editor
    // page fail to load instead of the drawer showing its own "re-run"
    // empty state — exactly the crash the v:2 version-check design exists to
    // prevent.
    const { jobId } = await createJob({ jobDetails, status: "BOOKMARKED" });
    await attachGeneratedMaterials(jobId, {
      tailoredResume: makeResume(),
      status: "DRAFT",
    });

    const job = await getJob(jobId);
    const resumeId = (await getResumeByJobId(jobId)).id;

    // Write a pre-refactor-shaped blob directly, bypassing the app's own
    // write path (which always writes valid v:2 JSON) to simulate a row
    // that predates this schema.
    await prisma.aTSAnalysis.create({
      data: {
        contentJson: JSON.stringify({
          keyword_analysis: [],
          scores: { composite_score: 80 },
          improvements: [],
          summary: "old shape",
        }),
        resume: { connect: { id: resumeId } },
      },
    });

    const resume = await getResumeByJobId(jobId);
    expect(resume.atsAnalysis).toBeNull();
    expect(job.id).toBe(jobId);
  });
});

describe("saveFitCheck — persisted per resume", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  it("round-trips through getResumeByJobId, and upserts on a second save", async () => {
    const { jobId } = await createJob({ jobDetails, status: "BOOKMARKED" });
    await attachGeneratedMaterials(jobId, {
      tailoredResume: makeResume(),
      status: "DRAFT",
    });

    await saveFitCheck(jobId, fitCheck);
    const resume = await getResumeByJobId(jobId);
    expect(resume.fitCheck).toEqual(fitCheck);

    const updated: FitCheckJSON = { ...fitCheck, fit_level: "strong" };
    await saveFitCheck(jobId, updated);
    const resumeAfterUpdate = await getResumeByJobId(jobId);
    expect(resumeAfterUpdate.fitCheck?.fit_level).toBe("strong");
  });
});

describe("saveFitCheckForJob — bookmark-stage quick fit check", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  it("persists against Job.fitCheckId (no Resume required) and surfaces via getAllJob", async () => {
    const { jobId } = await createJob({ jobDetails, status: "BOOKMARKED" });

    await saveFitCheckForJob(jobId, fitCheck);

    const jobs = await getAllJob();
    const saved = jobs.find((j) => j.id === jobId);
    expect(saved?.fitCheck?.contentJson).toBe(JSON.stringify(fitCheck));

    const updated: FitCheckJSON = { ...fitCheck, fit_level: "mismatch" };
    await saveFitCheckForJob(jobId, updated);
    const jobsAfterUpdate = await getAllJob();
    const savedAfterUpdate = jobsAfterUpdate.find((j) => j.id === jobId);
    expect(JSON.parse(savedAfterUpdate!.fitCheck!.contentJson).fit_level).toBe(
      "mismatch"
    );
  });
});

describe("deleteBookmarksOlderThan — the destructive bulk-cleanup path", () => {
  beforeEach(async () => {
    await wipeAllTables();
  });

  it("deletes only BOOKMARKED jobs older than the cutoff, sparing tracked jobs and recent bookmarks", async () => {
    const oldBookmark = await createJob({ jobDetails, status: "BOOKMARKED" });
    const recentBookmark = await createJob({
      jobDetails,
      status: "BOOKMARKED",
    });
    const oldTrackedJob = await createJob({ jobDetails, status: "DRAFT" });

    const fortyDaysAgo = new Date(Date.now() - 40 * 86_400_000);
    await prisma.job.update({
      where: { id: oldBookmark.jobId },
      data: { createdAt: fortyDaysAgo },
    });
    await prisma.job.update({
      where: { id: oldTrackedJob.jobId },
      data: { createdAt: fortyDaysAgo },
    });

    const result = await deleteBookmarksOlderThan(30);
    expect(result).toEqual({ count: 1 });

    const remainingIds = (await getAllJob()).map((j) => j.id);
    expect(remainingIds).not.toContain(oldBookmark.jobId);
    expect(remainingIds).toContain(recentBookmark.jobId);
    expect(remainingIds).toContain(oldTrackedJob.jobId);
  });
});
