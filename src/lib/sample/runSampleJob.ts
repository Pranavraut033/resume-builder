/**
 * "Try a sample": writes the fictional sample profile + job through the same
 * Server Actions `runJobCreation` uses after its AI steps. No LLM, no network.
 *
 * ponytail: ids in localStorage; a DB flag if samples ever need to survive a
 * reinstall. The DB is still the source of truth for "does it exist" (the key
 * is only a cache for the banner), so a cleared key can't create a duplicate.
 */

import { useSyncExternalStore } from "react";

import { getAllJobs, createJob, saveFitCheck } from "@/actions/job";
import { createProfile, getAllProfiles } from "@/actions/profile";
import { deleteSample } from "@/actions/sampleProfile";
import { queryClient } from "@/components/AppShell";
import { clearProfileSelection } from "@/hooks/useProfileSelection";

import {
  SAMPLE_BASE_PROFILE,
  SAMPLE_COVER_LETTER,
  SAMPLE_DEEP_ANALYSIS,
  SAMPLE_FIT_CHECK,
  SAMPLE_JOB_DETAILS,
  SAMPLE_JOB_URL,
  SAMPLE_PROFILE_LABEL,
  SAMPLE_TAILORED_RESUME,
} from "./fixtures";

export { SAMPLE_PROFILE_LABEL };

const STORAGE_KEY = "udaan.sample";

export type SampleRef = { profileId: number; jobId: number };

const listeners = new Set<() => void>();
let cache: { raw: string | null; ref: SampleRef | null } | undefined;

function readRef(): SampleRef | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  // Stable object per raw value: useSyncExternalStore loops on a new one per call.
  if (cache?.raw !== raw) {
    let ref: SampleRef | null = null;
    try {
      const parsed = raw ? JSON.parse(raw) : null;
      if (
        typeof parsed?.profileId === "number" &&
        typeof parsed?.jobId === "number"
      ) {
        ref = { profileId: parsed.profileId, jobId: parsed.jobId };
      }
    } catch {
      ref = null;
    }
    cache = { raw, ref };
  }
  return cache.ref;
}

function writeRef(ref: SampleRef | null) {
  if (ref) localStorage.setItem(STORAGE_KEY, JSON.stringify(ref));
  else localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((l) => l());
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

/** The stored sample ids, or null when there is no sample. */
export function useSampleRef(): SampleRef | null {
  return useSyncExternalStore(subscribe, readRef, () => null);
}

function refreshQueries() {
  for (const key of ["jobs", "profiles", "profile", "job"]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}

async function findSample(): Promise<SampleRef | null> {
  const profile = (await getAllProfiles()).find(
    (p) => p.label === SAMPLE_PROFILE_LABEL
  );
  if (!profile) return null;
  const job = (await getAllJobs(profile.id)).find(
    (j) => j.url === SAMPLE_JOB_URL
  );
  return job ? { profileId: profile.id, jobId: job.id } : null;
}

/** Creates the sample (or reuses the existing one) and returns its job id. */
export async function runSampleJob(): Promise<number> {
  const existing = await findSample();
  if (existing) {
    writeRef(existing);
    return existing.jobId;
  }

  const profiles = await getAllProfiles();
  const profileId =
    profiles.find((p) => p.label === SAMPLE_PROFILE_LABEL)?.id ??
    (await createProfile(SAMPLE_PROFILE_LABEL, SAMPLE_BASE_PROFILE)).id;

  const { jobId } = await createJob({
    jobDetails: SAMPLE_JOB_DETAILS,
    url: SAMPLE_JOB_URL,
    tailoredResume: SAMPLE_TAILORED_RESUME,
    coverLetterText: SAMPLE_COVER_LETTER,
    atsAnalysis: SAMPLE_DEEP_ANALYSIS,
    profileId,
  });
  await saveFitCheck(jobId, SAMPLE_FIT_CHECK);

  writeRef({ profileId, jobId });
  refreshQueries();
  return jobId;
}

/** Looks the sample up again: after a restore the stored ids mean nothing. */
export async function resyncSample(): Promise<void> {
  writeRef(await findSample().catch(() => null));
}

/**
 * Deletes the sample job and profile and forgets the stored ids. Returns true
 * when the profile was kept because the user has made it their own.
 */
export async function removeSample(): Promise<boolean> {
  let kept = false;
  const ref = readRef() ?? (await findSample());
  if (ref) {
    const { profile } = await deleteSample(ref);
    kept = profile === "kept";
    if (
      profile === "deleted" &&
      localStorage.getItem("selected-profile-id") === String(ref.profileId)
    ) {
      clearProfileSelection();
    }
  }
  writeRef(null);
  refreshQueries();
  return kept;
}
