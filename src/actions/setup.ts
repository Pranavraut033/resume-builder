"use server";

import { getShareContact } from "@/actions/mcpPrivacy";
import { prisma } from "@/lib/prisma";
import { SAMPLE_JOB_URL, SAMPLE_PROFILE_LABEL } from "@/lib/sample/fixtures";
import {
  findFirstName,
  SetupMaterial,
  SetupMaterialSchema,
} from "@/lib/setup/setupMaterial";

// Shared with the MCP process through the same SQLite file (get_setup).
const KEY = "setup.material";
// In the database, not localStorage: a fresh app always opens the introduction.
const SEEN_KEY = "setup.seen";

export interface SetupState {
  material: SetupMaterial | null;
  /** The introduction has opened by itself once. */
  seen: boolean;
  /** A profile that is not the sample exists. */
  hasProfile: boolean;
  /** Newest real job with a resume, created since the setup started. */
  jobId: number | null;
  /** Assistant calls since the setup started. */
  calls: string[];
  /** "Share contact details with your assistant" is on. */
  contactShared: boolean;
}

export async function getSetupMaterial(): Promise<SetupMaterial | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
  if (!row) return null;
  try {
    return SetupMaterialSchema.parse(JSON.parse(row.value));
  } catch {
    return null;
  }
}

async function write(material: SetupMaterial): Promise<void> {
  const value = JSON.stringify(SetupMaterialSchema.parse(material));
  await prisma.appSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value },
    update: { value },
  });
}

/** Begins the setup, or adds the resume to the one under way. */
export async function saveSetup(
  resume?: NonNullable<SetupMaterial["resume"]>
): Promise<void> {
  const stored = await getSetupMaterial();
  // A finished setup is over: this starts a new one.
  const current = stored?.finishedJobId == null ? stored : null;
  await write({
    startedAt: new Date().toISOString(),
    resume: null,
    firstName: null,
    ...current,
    ...(resume && { resume, firstName: findFirstName(resume.text) }),
    finishedJobId: null,
  });
}

export async function markSetupSeen(): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: SEEN_KEY },
    create: { key: SEEN_KEY, value: "true" },
    update: {},
  });
}

export async function clearSetup(): Promise<void> {
  await prisma.appSetting.deleteMany({ where: { key: KEY } });
}

/**
 * Where the setup stands. The first real job ends it: the resume
 * text is deleted right then, and only the job id stays until it is opened.
 */
export async function getSetupState(): Promise<SetupState> {
  const material = await getSetupMaterial();
  const profiles = await prisma.profile.count({
    where: { label: { not: SAMPLE_PROFILE_LABEL } },
  });
  const state = {
    material,
    seen: (await prisma.appSetting.count({ where: { key: SEEN_KEY } })) > 0,
    hasProfile: profiles > 0,
    jobId: null,
    calls: [],
    contactShared: await getShareContact(),
  };
  if (!material) return state;

  if (material.finishedJobId !== null) {
    const exists = await prisma.job.count({
      where: { id: material.finishedJobId },
    });
    if (exists) return { ...state, jobId: material.finishedJobId };
    await clearSetup();
    return { ...state, material: null };
  }

  const since = { gte: new Date(material.startedAt) };
  const [job, calls] = await Promise.all([
    prisma.job.findFirst({
      where: {
        createdAt: since,
        status: { not: "BOOKMARKED" },
        resume: { isNot: null },
        OR: [{ url: null }, { url: { not: SAMPLE_JOB_URL } }],
      },
      orderBy: { id: "desc" },
      select: { id: true },
    }),
    prisma.mcpCall.findMany({
      where: { createdAt: since },
      select: { tool: true },
      distinct: ["tool"],
    }),
  ]);
  // Without a resume here (replayed with a profile) a job made by hand is not it.
  if (job && (material.resume || calls.length > 0)) {
    const finished = {
      ...material,
      resume: null,
      finishedJobId: job.id,
    };
    await write(finished);
    return { ...state, material: finished, jobId: job.id };
  }
  return { ...state, calls: calls.map((c) => c.tool) };
}
