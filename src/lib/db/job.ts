import {
  Company,
  Contact,
  CoverLetter,
  Customization,
  Job,
} from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  DEFAULT_CUSTOMIZATION,
  SanitizedCustomization,
  validateCustomization,
} from "@/types/customization";
import {
  DocumentAnalysisJSON,
  DocumentAnalysisSchema,
} from "@/types/documentAnalysis";
import { FitCheckJSON, FitCheckSchema } from "@/types/fitCheck";
import { JobStatus, JOB_STATUSES } from "@/types/job";
import { ReaderPersona, ReaderPersonaSchema } from "@/types/readerPersona";
import {
  ResumeJSON,
  JobDetailsJSON,
  normalizeEducation,
  normalizeSkills,
} from "@/types/resume";

// Read functions used directly by the MCP server (src/mcp/server.ts), which
// must never import anything that transitively pulls in next/cache — that's
// the whole reason this file (rather than src/actions/job.ts, "use server"
// + a top-level `import { revalidatePath } from "next/cache"`) exists. These
// four have no revalidatePath call and never did; they're here so the MCP
// bundle doesn't need `next` itself resolvable at runtime just to read a job.

export type JobData = Omit<Job, "baseProfileAnalysis"> & {
  details: JobDetailsJSON;
  baseProfileAnalysis: DocumentAnalysisJSON | null;
  contact: Contact | null;
  company: Company;
};

/**
 * Get full job context with all details for resume editing
 * Includes parsed job details for LLM-assisted generation
 */
/**
 * Parse a stored DocumentAnalysisJSON blob, falling back to null (and
 * logging) on any failure — including a pre-v:3 blob that no longer
 * matches the schema. Mirrors getJob()'s own inline baseProfileAnalysis
 * guard below; factored out so getResumeByJobId/createResume don't each
 * carry an unguarded `.parse()` that would crash the whole page load on a
 * single stale row instead of letting the drawer show its own re-run state.
 */
function safeParseDocumentAnalysis(
  contentJson: string | undefined,
  jobId: number
): DocumentAnalysisJSON | null {
  if (!contentJson) return null;
  try {
    return DocumentAnalysisSchema.parse(JSON.parse(contentJson));
  } catch {
    console.error("Failed to parse atsAnalysis contentJson for job", jobId);
    return null;
  }
}

/**
 * Same contract as safeParseDocumentAnalysis above, for FitCheck blobs.
 * Uses safeParse (not parse+catch) because FitCheckSchema's `v: z.literal(2)`
 * deliberately rejects pre-v:3 rows — that's an expected "predates the new
 * format, re-run it" case, not a parse bug.
 */
function safeParseFitCheck(
  contentJson: string | undefined,
  jobId: number
): FitCheckJSON | null {
  if (!contentJson) return null;
  const result = FitCheckSchema.safeParse(JSON.parse(contentJson));
  if (!result.success) {
    console.error("Failed to parse fitCheck contentJson for job", jobId);
    return null;
  }
  return result.data;
}

export async function getJob(jobId: number) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    include: {
      company: true,
      contact: true,
      baseProfileAnalysis: true,
    },
  });

  let jobDetails: JobDetailsJSON;
  try {
    jobDetails = JSON.parse(job.jobDetailsJson) as JobDetailsJSON;
  } catch {
    throw new Error(`Failed to parse jobDetailsJson for job ${jobId}`);
  }

  let baseProfileAnalysis: DocumentAnalysisJSON | null = null;
  if (job.baseProfileAnalysis?.contentJson) {
    try {
      baseProfileAnalysis = DocumentAnalysisSchema.parse(
        JSON.parse(job.baseProfileAnalysis.contentJson)
      );
    } catch {
      console.error(
        "Failed to parse baseProfileAnalysis contentJson for job",
        jobId
      );
    }
  }

  return {
    ...job,
    details: jobDetails,
    baseProfileAnalysis: baseProfileAnalysis,
  };
}
export type ResumeWithDetails = Omit<
  import("@prisma/client").Resume,
  "contentJson"
> & {
  contentJson: ResumeJSON;
  customizations: Customization;
  atsAnalysis: DocumentAnalysisJSON | null;
  fitCheck: FitCheckJSON | null;
};
export async function getResumeByJobId(
  jobId: number,
  allowNull?: false
): Promise<ResumeWithDetails>;

export async function getResumeByJobId(
  jobId: number,
  allowNull?: true
): Promise<null | ResumeWithDetails>;

export async function getResumeByJobId(
  jobId: number,
  allowNull: boolean = false
): Promise<null | ResumeWithDetails> {
  return await prisma.job
    .findFirstOrThrow({
      where: { id: jobId },
      select: {
        resume: {
          include: { customizations: true, atsAnalysis: true, fitCheck: true },
        },
      },
    })
    .then((job) => {
      if (!job.resume) {
        if (allowNull) {
          return null;
        }
        throw new Error(`Resume not found for job ${jobId}`);
      }

      const contentJson = JSON.parse(job.resume.contentJson) as ResumeJSON;
      return {
        ...job.resume,
        contentJson: {
          ...contentJson,
          skills: normalizeSkills(contentJson.skills),
          education: normalizeEducation(contentJson.education),
        },
        // Guarded like getJob()'s baseProfileAnalysis above: a stale
        // pre-v:3 blob must fall back to null and let the drawer's own
        // "predates the new format, re-run it" empty state handle it — not
        // throw and take down the whole job-editor page load with it.
        atsAnalysis: safeParseDocumentAnalysis(
          job.resume.atsAnalysis?.contentJson,
          jobId
        ),
        fitCheck: safeParseFitCheck(job.resume.fitCheck?.contentJson, jobId),
      };
    });
}

/**
 * Check if a cover letter exists for a job, and create one if it doesn't. Returns the cover letter with its customization.
 * @param jobId The ID of the job to get or create a cover letter for.
 * @returns The cover letter with its customization.
 */
export async function getCoverLetterByJobId(
  jobId: number
): Promise<CoverLetter & { customizations: Customization }> {
  return await prisma.job
    .findFirstOrThrow({
      where: { id: jobId },
      select: { coverLetter: { include: { customizations: true } } },
    })
    .then(async (job) => {
      if (!job.coverLetter) {
        const defaults = await getDefaultCustomization();
        const coverLetter = await prisma.coverLetter.create({
          data: {
            contentText: "",
            customizations: { create: defaults },
          },
          include: { customizations: true },
        });
        await prisma.job.update({
          where: { id: jobId },
          data: { coverLetterId: coverLetter.id },
        });
        return coverLetter;
        // throw new Error(`Cover letter not found for job ${jobId}`);
      }

      return job.coverLetter;
    });
}

export type JobRecord = Job & {
  company: Company;
  contact: Contact | null;
  status: JobStatus;
  fitCheck: { contentJson: string } | null;
  resume: { fitCheck: { contentJson: string } | null } | null;
};

export async function getAllJob(
  profileId?: number | null
): Promise<JobRecord[]> {
  const jobList = await prisma.job.findMany({
    where: profileId ? { profileId } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      company: true,
      contact: true,
      fitCheck: true,
      resume: { select: { fitCheck: { select: { contentJson: true } } } },
    },
  });

  return jobList as unknown as JobRecord[];
}

/**
 * Look up an existing job by its posting URL — used to dedupe bookmarks
 * (both the in-app queue and the MCP bookmark flow) so pasting/submitting
 * the same URL twice doesn't create a second row.
 */
export async function findJobByUrl(
  url: string
): Promise<{ id: number; status: string; createdAt: Date } | null> {
  return prisma.job.findFirst({
    where: { url },
    select: { id: true, status: true, createdAt: true },
  });
}

/** Next-free status write (the action wrapper adds revalidation). */
export async function updateJobStatus(id: number, status: JobStatus) {
  if (!JOB_STATUSES.includes(status)) {
    throw new Error(`Invalid job status: ${status}`);
  }
  await prisma.job.update({ where: { id }, data: { status } });
  return { success: true };
}

/**
 * Rename a job by hand (jobs saved without AI start with guessed names).
 * Keeps the three places a name lives in step: role, company row, details JSON.
 */
export async function updateJobTitleAndCompany(
  id: number,
  title: string,
  company: string
) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id },
    select: { jobDetailsJson: true, companyId: true },
  });
  let jobDetailsJson = job.jobDetailsJson;
  try {
    const details = JSON.parse(job.jobDetailsJson ?? "");
    details.job.job_title = title;
    details.company.company_name = company;
    jobDetailsJson = JSON.stringify(details);
  } catch {
    // No readable details: the role and company columns still carry the names.
  }
  await prisma.job.update({
    where: { id },
    data: {
      role: title,
      jobDetailsJson,
      ...(job.companyId
        ? { company: { update: { name: company } } }
        : { company: { create: { name: company } } }),
    },
  });
  return { success: true };
}

/** Next-free notes write; null or empty clears the notes. */
export async function updateJobNotes(id: number, notes: string | null) {
  await prisma.job.update({ where: { id }, data: { notes: notes || null } });
  return { success: true };
}

/**
 * Replace (or clear, with null) who the job's reader is guessed to be. Only
 * `readerPersona` inside `jobDetailsJson` changes; every other field is
 * written back as stored. Throws on an invalid persona, nothing is written.
 */
export async function updateJobReaderPersona(
  id: number,
  persona: ReaderPersona | null
) {
  const readerPersona =
    persona === null ? null : ReaderPersonaSchema.parse(persona);
  const job = await prisma.job.findUniqueOrThrow({
    where: { id },
    select: { jobDetailsJson: true },
  });
  const details = JSON.parse(job.jobDetailsJson) as Record<string, unknown>;
  await prisma.job.update({
    where: { id },
    data: { jobDetailsJson: JSON.stringify({ ...details, readerPersona }) },
  });
  return { success: true };
}

/** Next-free delete (cascades to resume and cover letter). */
export async function deleteJob(id: number) {
  await prisma.job.delete({ where: { id } });
  return { success: true };
}

/**
 * Toggle a job's dashboard visibility. This is a view preference, not a
 * status change — hidden jobs still count toward the stat cards on `/`.
 */
export async function setJobHidden(
  id: number,
  hidden: boolean
): Promise<{ success: true }> {
  await prisma.job.update({
    where: { id },
    data: { hiddenAt: hidden ? new Date() : null },
  });
  return { success: true };
}

/**
 * Bulk-delete stale bookmarks. `status: "BOOKMARKED"` is load-bearing — it's
 * what keeps a tracked application from ever being caught by this.
 */
export async function deleteBookmarksOlderThan(
  days: number,
  profileId?: number | null
): Promise<{ count: number }> {
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const { count } = await prisma.job.deleteMany({
    where: {
      status: "BOOKMARKED",
      createdAt: { lt: cutoff },
      ...(profileId ? { profileId } : {}),
    },
  });
  return { count };
}

/**
 * Create a new job with parsed details, resume, and cover letter
 * Note: Job parsing, resume generation, and cover letter generation happen on client side
 */
export async function createJob(input: {
  jobDetails: JobDetailsJSON;
  tailoredResume?: ResumeJSON;
  coverLetterText?: string;
  atsAnalysis?: DocumentAnalysisJSON | null;
  url?: string;
  profileId?: number;
  status?: JobStatus;
}): Promise<{ jobId: number }> {
  const {
    jobDetails,
    tailoredResume,
    coverLetterText,
    atsAnalysis,
    url,
    profileId,
    status,
  } = input;

  const data: Parameters<typeof prisma.job.create>[0]["data"] = {
    role: jobDetails.job.job_title,
    description: jobDetails.raw_description,
    status: status ?? "DRAFT",
    jobDetailsJson: JSON.stringify(jobDetails),
    url: url || null,
    ...(profileId ? { profile: { connect: { id: profileId } } } : {}),
    company: {
      create: {
        name: jobDetails.company.company_name,
        industry: jobDetails.company.company_industry,
        description: jobDetails.company.company_description,
        marketPosition: jobDetails.company.company_market_position,
        locationCity: jobDetails.company.company_location_city,
        locationCountry: jobDetails.company.company_location_country,
        officeLocationDetails: jobDetails.company.office_location_details,
      },
    },
  };

  const hasContact =
    (!!jobDetails.contact &&
      (!!jobDetails.contact.contact_email ||
        !!jobDetails.contact.contact_phone ||
        !!jobDetails.contact.recruiter_name ||
        !!jobDetails.contact.recruiter_role)) ??
    false;

  if (hasContact) {
    data.contact = {
      create: {
        recruiterName: jobDetails.contact.recruiter_name,
        recruiterRole: jobDetails.contact.recruiter_role,
        contactEmail: jobDetails.contact.contact_email,
        contactPhone: jobDetails.contact.contact_phone,
        contactWhatsappAvailable: jobDetails.contact.contact_whatsapp_available,
      },
    };
  }

  if (atsAnalysis) {
    data.baseProfileAnalysis = {
      create: { contentJson: JSON.stringify(atsAnalysis) },
    };
  }

  const defaults = await getDefaultCustomization();

  if (tailoredResume) {
    data.resume = {
      create: {
        contentJson: JSON.stringify(tailoredResume),
        customizations: { create: defaults },
      },
    };
  }

  if (coverLetterText) {
    data.coverLetter = {
      create: {
        contentText: coverLetterText,
        customizations: { create: defaults },
      },
    };
  }
  const job = await prisma.job.create({ data });

  return { jobId: job.id };
}

/**
 * Attach generated materials (resume, cover letter, ATS analysis) to a job
 * that doesn't have any yet — e.g. flipping a bookmark (status
 * "BOOKMARKED", no resume/coverLetter/baseProfileAnalysis rows) into a
 * fully tracked job. Uses nested `create`, mirroring createJob above, since
 * the child rows don't exist yet; updateResume/updateCoverLetter/
 * saveAtsAnalysis all assume they already do and would throw.
 */
export async function attachGeneratedMaterials(
  jobId: number,
  input: {
    tailoredResume?: ResumeJSON;
    coverLetterText?: string;
    atsAnalysis?: DocumentAnalysisJSON | null;
    status?: JobStatus;
  }
): Promise<{ success: true }> {
  const { tailoredResume, coverLetterText, atsAnalysis, status } = input;

  const data: Parameters<typeof prisma.job.update>[0]["data"] = {};
  const defaults = await getDefaultCustomization();

  if (tailoredResume) {
    data.resume = {
      create: {
        contentJson: JSON.stringify(tailoredResume),
        customizations: { create: defaults },
      },
    };
  }

  if (coverLetterText) {
    data.coverLetter = {
      create: {
        contentText: coverLetterText,
        customizations: { create: defaults },
      },
    };
  }

  if (atsAnalysis) {
    data.baseProfileAnalysis = {
      create: { contentJson: JSON.stringify(atsAnalysis) },
    };
  }

  if (status) {
    data.status = status;
  }

  await prisma.job.update({ where: { id: jobId }, data });

  return { success: true };
}

// Duplicated from src/actions/job.ts's updateOrCreateCustomization (kept in
// sync manually): that function stays untouched there since it has its own
// public contract, but importing it here would pull in the Next cache
// module via that "use server" file's top-level import.
export async function updateOrCreateCustomization({
  id,
  isDefault: _isDefault, // never writable here: only setDefaultCustomization owns it
  ...rest
}: SanitizedCustomization): Promise<Customization> {
  validateCustomization(rest);
  if (id) {
    return prisma.customization.update({
      where: { id },
      data: { ...rest, updatedAt: new Date() },
    });
  }

  // If no ID, create new customization
  return prisma.customization.create({
    data: {
      ...rest,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

export type CustomizationValues = Omit<
  SanitizedCustomization,
  "id" | "createdAt" | "updatedAt" | "isDefault"
>;

function stripCustomizationMeta(
  c: SanitizedCustomization
): CustomizationValues {
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    isDefault: _isDefault,
    ...values
  } = c;
  return values;
}

/** Look applied to new jobs: the `isDefault` row's fields, else the built-in. */
export async function getDefaultCustomization(): Promise<CustomizationValues> {
  const row = await prisma.customization.findFirst({
    where: { isDefault: true },
  });
  return stripCustomizationMeta(row ?? DEFAULT_CUSTOMIZATION);
}

/** Upsert the single `isDefault` row (attached to no resume or cover letter). */
export async function setDefaultCustomization(
  input: SanitizedCustomization
): Promise<void> {
  const values = stripCustomizationMeta(input);
  validateCustomization(values);
  await prisma.$transaction(async (tx) => {
    const existing = await tx.customization.findFirst({
      where: { isDefault: true },
      select: { id: true },
    });
    if (existing) {
      await tx.customization.update({
        where: { id: existing.id },
        data: { ...values, updatedAt: new Date() },
      });
    } else {
      await tx.customization.create({ data: { ...values, isDefault: true } });
    }
  });
}

const MAX_RESUME_SNAPSHOTS = 20;

/**
 * Update resume for a job. Snapshots the prior content first so it can be restored later.
 */
export async function updateResume(
  jobId: number,
  contentJson: ResumeJSON,
  customization: SanitizedCustomization,
  label = "Manual save"
) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    select: { resume: { select: { id: true, contentJson: true } } },
  });

  const nextContentJson = JSON.stringify(contentJson);

  await Promise.all([
    prisma.job.update({
      where: { id: jobId },
      data: {
        resume: {
          update: {
            contentJson: nextContentJson,
            updatedAt: new Date(),
          },
        },
      },
    }),
    updateOrCreateCustomization(customization),
    job.resume && job.resume.contentJson !== nextContentJson
      ? snapshotResume(job.resume.id, job.resume.contentJson, label)
      : Promise.resolve(),
  ]);

  return { success: true };
}

async function snapshotResume(
  resumeId: number,
  contentJson: string,
  label: string
) {
  await prisma.resumeSnapshot.create({
    data: { resumeId, contentJson, label },
  });

  const stale = await prisma.resumeSnapshot.findMany({
    where: { resumeId },
    orderBy: { createdAt: "desc" },
    skip: MAX_RESUME_SNAPSHOTS,
    select: { id: true },
  });
  if (stale.length > 0) {
    await prisma.resumeSnapshot.deleteMany({
      where: { id: { in: stale.map((s) => s.id) } },
    });
  }
}

export async function saveAtsAnalysis(
  jobId: number,
  atsAnalysis: DocumentAnalysisJSON
) {
  const resume = await prisma.job
    .findFirstOrThrow({
      where: { id: jobId },
      select: { resume: { select: { id: true, aTSAnalysisId: true } } },
    })
    .then((job) => job.resume);

  if (!resume)
    throw new Error(
      `Cannot save ATS analysis: Resume not found for job ${jobId}`
    );

  const now = new Date();
  await prisma.resume.update({
    where: { id: resume.id },
    data: {
      updatedAt: now,
      atsAnalysis: {
        ...(resume.aTSAnalysisId
          ? { update: { contentJson: JSON.stringify(atsAnalysis) } }
          : { create: { contentJson: JSON.stringify(atsAnalysis) } }),
      },
    },
  });

  return { success: true };
}

/**
 * Persist a Fit Check result. Mirrors saveAtsAnalysis above — same
 * upsert-through-the-relation shape, against the FitCheck table rather than
 * the (historically named) ATSAnalysis one.
 *
 * This write path is what makes the Fit Check drawer reopen with its last
 * result instead of forgetting it, and it is also what /documents reads to
 * rank jobs by fit level.
 */
export async function saveFitCheck(jobId: number, fitCheck: FitCheckJSON) {
  const resume = await prisma.job
    .findFirstOrThrow({
      where: { id: jobId },
      select: { resume: { select: { id: true, fitCheckId: true } } },
    })
    .then((job) => job.resume);

  if (!resume)
    throw new Error(`Cannot save fit check: Resume not found for job ${jobId}`);

  const now = new Date();
  await prisma.resume.update({
    where: { id: resume.id },
    data: {
      updatedAt: now,
      fitCheck: {
        ...(resume.fitCheckId
          ? { update: { contentJson: JSON.stringify(fitCheck) } }
          : { create: { contentJson: JSON.stringify(fitCheck) } }),
      },
    },
  });

  return { success: true };
}

/**
 * Persist a bookmark-stage "quick fit check" — run against the base
 * Profile (no Resume exists yet for a BOOKMARKED job). Same
 * upsert-through-the-relation shape as saveFitCheck above, but keyed off
 * Job.fitCheckId directly since there is no Resume to hang it off.
 */
export async function saveFitCheckForJob(
  jobId: number,
  fitCheck: FitCheckJSON
) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    select: { id: true, fitCheckId: true },
  });

  await prisma.job.update({
    where: { id: job.id },
    data: {
      fitCheck: {
        ...(job.fitCheckId
          ? { update: { contentJson: JSON.stringify(fitCheck) } }
          : { create: { contentJson: JSON.stringify(fitCheck) } }),
      },
    },
  });

  return { success: true };
}

/**
 * Update cover letter for a job
 */
export async function updateCoverLetter(
  jobId: number,
  contentText: string,
  customization: SanitizedCustomization
) {
  await Promise.all([
    prisma.job.update({
      where: { id: jobId },
      data: { coverLetter: { update: { contentText, updatedAt: new Date() } } },
    }),
    updateOrCreateCustomization(customization),
  ]);

  return { success: true };
}

/** List saved version snapshots for a job's resume, newest first. */
export async function getResumeSnapshots(jobId: number) {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    select: {
      resume: {
        select: {
          snapshots: {
            orderBy: { createdAt: "desc" },
            select: { id: true, label: true, createdAt: true },
          },
        },
      },
    },
  });

  return job.resume?.snapshots ?? [];
}

/** Restore a resume to a prior snapshot, snapshotting the current content first. */
export async function restoreResumeSnapshot(
  jobId: number,
  snapshotId: number
): Promise<ResumeJSON> {
  const job = await prisma.job.findUniqueOrThrow({
    where: { id: jobId },
    select: { resume: { select: { id: true, contentJson: true } } },
  });

  if (!job.resume) {
    throw new Error(`Resume not found for job ${jobId}`);
  }

  const snapshot = await prisma.resumeSnapshot.findUniqueOrThrow({
    where: { id: snapshotId },
  });

  if (snapshot.resumeId !== job.resume.id) {
    throw new Error(`Snapshot ${snapshotId} does not belong to job ${jobId}`);
  }

  await snapshotResume(job.resume.id, job.resume.contentJson, "Before restore");
  await prisma.resume.update({
    where: { id: job.resume.id },
    data: { contentJson: snapshot.contentJson, updatedAt: new Date() },
  });

  const restored = JSON.parse(snapshot.contentJson) as ResumeJSON;
  return {
    ...restored,
    skills: normalizeSkills(restored.skills),
    education: normalizeEducation(restored.education),
  };
}

export async function createResume(
  resume: ResumeJSON,
  jobId: number
): Promise<ResumeWithDetails> {
  const defaults = await getDefaultCustomization();
  return await prisma.resume
    .create({
      data: {
        contentJson: JSON.stringify(resume),
        customizations: { create: defaults },
        jobs: { connect: { id: jobId } },
      },
      include: { customizations: true, atsAnalysis: true },
    })
    .then((resume) => ({
      ...resume,
      contentJson: JSON.parse(resume.contentJson),
      atsAnalysis: safeParseDocumentAnalysis(
        resume.atsAnalysis?.contentJson,
        jobId
      ),
      fitCheck: null,
    }));
}
