import { normalizeListingUrl } from "@/lib/email/listingUrl";
import { prisma } from "@/lib/prisma";

// Job-alert listings for the MCP server. Like ./job.ts, nothing here may pull
// in next/cache. Errors are thrown, so a broken database can't look like an
// empty list the way it does through getJobListings().

/** Listings first seen since `since` that are neither dismissed nor saved as a job, newest first. */
export async function getOpenListings(since: Date) {
  const [listings, jobs] = await Promise.all([
    prisma.jobListing.findMany({
      where: { hiddenAt: null, firstSeenAt: { gte: since } },
      orderBy: [{ firstSeenAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        title: true,
        companyName: true,
        location: true,
        url: true,
      },
    }),
    prisma.job.findMany({
      where: { url: { not: null } },
      select: { url: true },
    }),
  ]);
  const saved = new Set(jobs.map((job) => normalizeListingUrl(job.url!)));
  return listings.filter((listing) => !saved.has(listing.url));
}

export async function getListingUrl(id: number): Promise<string | null> {
  const listing = await prisma.jobListing.findUnique({
    where: { id },
    select: { url: true },
  });
  return listing?.url ?? null;
}

/** Dismiss or restore. Returns how many listings matched. */
export async function setListingsHidden(
  ids: number[],
  hidden: boolean
): Promise<number> {
  const { count } = await prisma.jobListing.updateMany({
    where: { id: { in: ids } },
    data: { hiddenAt: hidden ? new Date() : null },
  });
  return count;
}
