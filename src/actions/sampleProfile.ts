"use server";

import { prisma } from "@/lib/prisma";
import { SAMPLE_PROFILE_LABEL } from "@/lib/sample/fixtures";

/**
 * Deletes the sample profile only. `deleteProfile` in `@/actions/profile`
 * refuses to remove the last profile, which is exactly the sample's situation
 * on a fresh database; matching the label as well as the id keeps this from
 * ever touching a real profile.
 */
export async function deleteSampleProfile(id: number): Promise<void> {
  await prisma.profile.deleteMany({
    where: { id, label: SAMPLE_PROFILE_LABEL },
  });
}
