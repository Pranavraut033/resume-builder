import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  SAMPLE_BASE_PROFILE,
  SAMPLE_JOB_DETAILS,
  SAMPLE_JOB_URL,
  SAMPLE_PROFILE_LABEL,
  SAMPLE_TAILORED_RESUME,
} from "@/lib/sample/fixtures";

// Own SQLite file, set before src/lib/prisma.ts is imported (see backup.test.ts).
const REPO_ROOT = path.join(__dirname, "../..");
const TEST_DB_PATH = path.join(REPO_ROOT, ".vitest-setup-test.db");
process.env.DATABASE_URL = `file:${TEST_DB_PATH}`;

function cleanupDbFiles() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    fs.rmSync(TEST_DB_PATH + suffix, { force: true });
  }
}

let prisma: typeof import("@/lib/prisma").prisma;
let profiles: typeof import("./profile");
let setup: typeof import("./setup");
let server: typeof import("@/mcp/server");

beforeAll(async () => {
  cleanupDbFiles();
  execSync("npx prisma db push --accept-data-loss", {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_URL: `file:${TEST_DB_PATH}` },
    stdio: "pipe",
  });
  ({ prisma } = await import("@/lib/prisma"));
  profiles = await import("./profile");
  setup = await import("./setup");
  server = await import("@/mcp/server");
}, 60_000);

afterAll(async () => {
  await prisma.$disconnect();
  cleanupDbFiles();
});

beforeEach(async () => {
  await prisma.job.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.appSetting.deleteMany();
  await prisma.mcpCall.deleteMany();
});

const EMAIL = "robin@mail.example.com";
const PHONE = "+49 30 5550199";
const resume = {
  name: "cv.pdf",
  text: `Robin Falk\n${EMAIL} ${PHONE}\nReact developer since 2019 in Leipzig.`,
};
type Tool = {
  handler: (a: unknown, b: unknown) => Promise<{ content: { text: string }[] }>;
};
async function call(name: string, args: unknown = {}) {
  const tools = (
    server.buildServer(server.defaultDeps) as unknown as {
      _registeredTools: Record<string, Tool>;
    }
  )._registeredTools;
  return JSON.parse((await tools[name].handler(args, {})).content[0].text);
}

function addJob(url: string, profileId: number) {
  return server.defaultDeps.createJob({
    jobDetails: SAMPLE_JOB_DETAILS,
    url,
    tailoredResume: SAMPLE_TAILORED_RESUME,
    profileId,
  });
}

describe("the sample person is never the default", () => {
  it("puts a real profile first, and MCP offers only real ones", async () => {
    const sample = await profiles.createProfile(
      SAMPLE_PROFILE_LABEL,
      SAMPLE_BASE_PROFILE
    );
    expect(await call("list_profiles")).toEqual([]);
    expect((await call("get_profile")).ok).toBe(false);
    expect(await server.defaultDeps.getProfileById(sample.id)).not.toBeNull();

    const mine = await profiles.createProfile("Mine", {
      ...SAMPLE_BASE_PROFILE,
      header: { ...SAMPLE_BASE_PROFILE.header, name: "Robin Falk" },
    });
    expect((await profiles.getAllProfiles())[0].id).toBe(mine.id);
    expect((await profiles.getProfileById(null))?.header.name).toBe(
      "Robin Falk"
    );
    expect((await call("get_profile")).profileId).toBe(mine.id);
  });
});

describe("first run", () => {
  const createMine = () => {
    const { photoDataUrl: _photo, ...header } = SAMPLE_BASE_PROFILE.header;
    const { sectionLayout: _layout, ...body } = SAMPLE_BASE_PROFILE;
    return call("create_profile", {
      profile: {
        ...body,
        header: {
          ...header,
          email: "[email hidden]",
          phone: "[phone hidden]",
          location: null,
        },
      },
    });
  };

  it("hides contact details in the resume text and restores them", async () => {
    await setup.saveSetup();
    expect((await call("get_setup")).firstRun).toBe(false);
    await setup.saveSetup(resume);
    expect((await setup.getSetupState()).material?.firstName).toBe("Robin");

    const got = await call("get_setup");
    expect(got.firstRun).toBe(true);
    expect(got.resumeText).toContain("[email hidden]");
    expect(JSON.stringify(got)).not.toContain(EMAIL);
    expect(JSON.stringify(got)).not.toContain("5550199");

    const { profileId } = await createMine();
    const stored = await profiles.getProfileById(profileId);
    expect(stored?.header).toMatchObject({ email: EMAIL, phone: PHONE });
    // Asked again half-way, it must not create a second profile.
    expect((await call("get_setup")).steps[1]).toContain("already exists");
  });

  it("makes the first job in two rounds, and only the first", async () => {
    await setup.saveSetup(resume);
    const { draftId } = await call("get_setup");
    await createMine();
    await call("get_prompt", {
      purpose: "parse_job",
      draftId,
      input: { jobDescription: "We look for a React developer in Leipzig." },
    });
    const parsed = await call("submit", {
      purpose: "parse_job",
      draftId,
      result: SAMPLE_JOB_DETAILS,
    });
    expect(parsed.next).toBe("generate_tailored_resume");
    expect(parsed.nextPrompt.userPrompt).toBeTruthy();

    const saved = await call("submit", {
      purpose: "generate_tailored_resume",
      draftId,
      result: { summary: "React developer in Leipzig." },
    });
    expect(saved).toMatchObject({ ok: true, next: null });
    expect(saved.nextPrompt).toBeUndefined();
    expect(saved.hint).toContain("back to Udaan");
    const job = await prisma.job.findUnique({
      where: { id: saved.jobId },
      include: { resume: true, coverLetter: true },
    });
    expect(job?.resume).not.toBeNull();
    expect(job?.coverLetter).toBeNull();

    expect((await call("get_setup")).firstRun).toBe(false);
    const normal = await call("submit", {
      purpose: "parse_job",
      result: SAMPLE_JOB_DETAILS,
    });
    expect(normal.next).toBe("analyze_document");
  });

  it("can be replayed with an existing profile and no resume", async () => {
    await profiles.createProfile("Mine", SAMPLE_BASE_PROFILE);
    expect((await setup.getSetupState()).seen).toBe(false);
    await setup.markSetupSeen();
    await setup.saveSetup();

    // A job made by hand meanwhile doesn't end it.
    const { id } = (await profiles.getAllProfiles())[0];
    await addJob("https://jobs.example.com/hand", id);
    expect(await setup.getSetupState()).toMatchObject({
      seen: true,
      jobId: null,
    });

    await prisma.job.deleteMany();
    const got = await call("get_setup");
    expect(got.firstRun).toBe(true);
    expect(got.resumeText).toBeUndefined();
    expect(got.steps[1]).toContain("already exists");
    const { jobId } = await addJob("https://jobs.example.com/2", id);
    expect((await setup.getSetupState()).jobId).toBe(jobId);
  });

  it("ends with the first real job and deletes the text", async () => {
    await setup.saveSetup(resume);
    const { id } = await profiles.createProfile("Mine", SAMPLE_BASE_PROFILE);
    await addJob(SAMPLE_JOB_URL, id);
    expect((await setup.getSetupState()).jobId).toBeNull();

    const { jobId } = await addJob("https://jobs.example.com/1", id);
    const done = await setup.getSetupState();
    expect(done.jobId).toBe(jobId);
    expect(done.material).toMatchObject({ resume: null, firstName: "Robin" });

    // A new resume after that starts over.
    await setup.saveSetup(resume);
    expect((await setup.getSetupState()).jobId).toBeNull();
  });
});
