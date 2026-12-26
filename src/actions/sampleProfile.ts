"use server";

import { prisma } from "@/lib/prisma";
import { SAMPLE_JOB_URL, SAMPLE_PROFILE_LABEL } from "@/lib/sample/fixtures";

/**
 * Deletes the sample job and the sample profile, and nothing else: the ids come
 * from localStorage and can point at real rows (after a restore), and a user
 * can turn the sample profile into their own. So the job must still have the
 * sample's URL, and the profile the sample's label, no edit since it was
 * created and no other job. A sample profile that is kept loses the label, or
 * "Add job" would still treat it as the sample.
 *
 * `deleteProfile` in `@/actions/profile` can't do this: it refuses to remove
 * the last profile, which is the sample's situation on a fresh database.
 */
export async function deleteSample(ids: {
  profileId: number;
  jobId: number;
}): Promise<{ profile: "deleted" | "kept" | "not found" }> {
  await prisma.job.deleteMany({
    where: { id: ids.jobId, url: SAMPLE_JOB_URL },
  });
  const sample = { id: ids.profileId, label: SAMPLE_PROFILE_LABEL };
  const deleted = await prisma.profile.deleteMany({
    where: {
      ...sample,
      // createProfile writes the same time to both; every save moves updatedAt.
      updatedAt: { equals: prisma.profile.fields.createdAt },
      rulesJson: null, // saving resume rules does not move updatedAt
      jobs: { none: {} },
    },
  });
  if (deleted.count > 0) return { profile: "deleted" };
  const kept = await prisma.profile.updateMany({
    where: sample,
    data: { label: "My profile" },
  });
  return { profile: kept.count > 0 ? "kept" : "not found" };
}
