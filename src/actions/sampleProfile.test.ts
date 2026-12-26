import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { comparableProfile } from "@/lib";
import {
  SAMPLE_BASE_PROFILE,
  SAMPLE_JOB_URL,
  SAMPLE_PROFILE_LABEL,
} from "@/lib/sample/fixtures";

// Own SQLite file, set before src/lib/prisma.ts is imported (see backup.test.ts).
const REPO_ROOT = path.join(__dirname, "../..");
const TEST_DB_PATH = path.join(REPO_ROOT, ".vitest-sample-test.db");
process.env.DATABASE_URL = `file:${TEST_DB_PATH}`;

function cleanupDbFiles() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    fs.rmSync(TEST_DB_PATH + suffix, { force: true });
  }
}

let prisma: typeof import("@/lib/prisma").prisma;
let createProfile: typeof import("./profile").createProfile;
let updateProfile: typeof import("./profile").updateProfile;
let getProfileById: typeof import("./profile").getProfileById;
let setResumeRules: typeof import("./profile").setResumeRules;
let deleteSample: typeof import("./sampleProfile").deleteSample;

beforeAll(async () => {
  cleanupDbFiles();
  execSync("npx prisma db push --accept-data-loss", {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_URL: `file:${TEST_DB_PATH}` },
    stdio: "pipe",
  });
  ({ prisma } = await import("@/lib/prisma"));
  ({ createProfile, updateProfile, getProfileById, setResumeRules } =
    await import("./profile"));
  ({ deleteSample } = await import("./sampleProfile"));
}, 60_000);

afterAll(async () => {
  await prisma.$disconnect();
  cleanupDbFiles();
});

const named = (name: string) => ({
  ...SAMPLE_BASE_PROFILE,
  header: { ...SAMPLE_BASE_PROFILE.header, name },
});

async function addJob(url: string, profileId?: number) {
  const { id } = await prisma.job.create({
    data: {
      url,
      profile: profileId ? { connect: { id: profileId } } : undefined,
      role: "Developer",
      description: "",
      jobDetailsJson: "{}",
      company: { create: { name: url } },
    },
  });
  return id;
}

describe("Remove sample", () => {
  let profileId: number;

  beforeEach(async () => {
    await prisma.job.deleteMany();
    await prisma.company.deleteMany();
    await prisma.profile.deleteMany();
    ({ id: profileId } = await createProfile(
      SAMPLE_PROFILE_LABEL,
      SAMPLE_BASE_PROFILE
    ));
  });

  const label = async () =>
    (await prisma.profile.findUnique({ where: { id: profileId } }))?.label;

  const kept = async () => {
    const { profile } = await deleteSample({ profileId, jobId: 0 });
    expect(await prisma.profile.count()).toBe(profile === "deleted" ? 0 : 1);
    return profile === "kept";
  };
  // Every save must land later than the creation, as it does in real use.
  const later = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("deletes the untouched sample", async () => {
    const jobId = await addJob(SAMPLE_JOB_URL, profileId);
    expect(await deleteSample({ profileId, jobId })).toEqual({
      profile: "deleted",
    });
    expect(await prisma.profile.count()).toBe(0);
    expect(await prisma.job.count()).toBe(0);
  });

  it("keeps a profile that got the user's name", async () => {
    await later();
    await updateProfile(profileId, named("Jane Doe"));
    expect(await label()).toBe("My profile");
    await deleteSample({ profileId, jobId: 0 });
    expect(await prisma.profile.count()).toBe(1);
  });

  it("also when an assistant sends the sample label along", async () => {
    await updateProfile(profileId, named("Jane Doe"), SAMPLE_PROFILE_LABEL);
    expect(await label()).toBe("My profile");
  });

  it("keeps a profile edited under the sample name, and unmarks it", async () => {
    await later();
    await updateProfile(profileId, { ...SAMPLE_BASE_PROFILE, summary: "Mine" });
    expect(await label()).toBe(SAMPLE_PROFILE_LABEL);
    expect(await kept()).toBe(true);
    expect(await label()).toBe("My profile");
  });

  it("does not rename while the name is empty", async () => {
    await updateProfile(profileId, named(""));
    expect(await label()).toBe(SAMPLE_PROFILE_LABEL);
  });

  it("keeps a profile with resume rules", async () => {
    expect(await setResumeRules(profileId, {})).toHaveProperty("rules");
    expect(await kept()).toBe(true);
  });

  it("keeps a profile that a real job uses", async () => {
    await addJob("https://example.com/real-job", profileId);
    expect(await kept()).toBe(true);
    expect(await prisma.job.count()).toBe(1);
  });

  it("keeps real rows that stale ids point at", async () => {
    const real = await createProfile("Mine", named("Jane Doe"));
    const jobId = await addJob("https://example.com/real-job");
    expect(await deleteSample({ profileId: real.id, jobId })).toEqual({
      profile: "not found",
    });
    expect(await prisma.profile.count()).toBe(2);
    expect(await prisma.job.count()).toBe(1);
  });
});

// The profile page refetches after each autosave and resets its editor when the
// row differs from what it saved, so half-filled entries must survive.
it("a saved profile reads back as the same content", async () => {
  const { id } = await createProfile("Mine", SAMPLE_BASE_PROFILE);
  const edited = {
    ...SAMPLE_BASE_PROFILE,
    header: { ...SAMPLE_BASE_PROFILE.header, phone: "", website: " " },
    summary: "",
    skills: [
      ...SAMPLE_BASE_PROFILE.skills,
      { name: "", category: "", tier: null },
      { name: " CSS ", category: null, tier: "primary" as const },
    ],
    education: [
      ...SAMPLE_BASE_PROFILE.education,
      {
        institution: "",
        degree: "",
        field: "",
        startDate: "",
        endDate: null,
        gpa: null,
        description: null,
      },
    ],
    hobbies: [""],
    awards: null,
  };
  await updateProfile(id, edited);
  const stored = await getProfileById(id);
  expect(comparableProfile(stored!)).toBe(comparableProfile(edited));
  expect(stored!.education).toHaveLength(edited.education.length);
});
