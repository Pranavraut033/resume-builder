// search_jobs: runs the free `jobsearch` plugin's CLI and returns its results,
// marking the ones already tracked in Udaan. Self-contained (own deps type) so
// src/mcp/server.ts only has to register `searchJobsTool`.
//
// The CLI is a separate project (a Claude Code plugin, plain Node script): we
// only run it, passing arguments as an argv array, never through a shell.

import { execFile } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { z } from "zod";

import { createJob, findJobByUrl } from "@/lib/db/job";
import { prisma } from "@/lib/prisma";

import type { JobDetailsJSON } from "@/types/resume";

const execFileAsync = promisify(execFile);

export interface BookmarkInput {
  url: string;
  title: string;
  company: string;
  location: string | null;
  summary: string | null;
}

export interface JobSearchDeps {
  /** Runs the CLI with these arguments and returns its JSON output as text. */
  runSearch(argv: string[]): Promise<string>;
  findJobByUrl(url: string): Promise<{ id: number; status: string } | null>;
  createBookmark(input: BookmarkInput): Promise<{ id: number }>;
  /** Path of search-jobs.mjs, or null when the plugin is not installed. */
  scriptPath(): string | null;
}

export const SearchJobsInput = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      'jobsearch query language: words = AND, | = OR, "quoted" = whole phrase, e.g. "social media|growth marketing". Matches job titles.'
    ),
  location: z
    .string()
    .optional()
    .describe('City or "remote"; matches any office text.'),
  days: z
    .number()
    .int()
    .min(1)
    .max(30)
    .optional()
    .describe(
      "Posted within this many days. Rounded up to the CLI's windows: 1, 3, 7 or 30."
    ),
  myGerman: z
    .enum(["A1", "A2", "B1", "B2", "C1", "C2"])
    .optional()
    .describe(
      "The user's German level. Adds germanFit (fits, stretch, check, no) and a summary per job; slower."
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("Max results (default 20, max 50)."),
  save: z
    .array(z.string())
    .optional()
    .describe(
      "Result urls to bookmark. Only urls that appear in this call's results are saved."
    ),
});

export type SearchJobsArgs = z.input<typeof SearchJobsInput>;

const INSTALL_MESSAGE =
  "Job search needs the free jobsearch plugin. Install it in Claude Code with: /plugin marketplace add Pranavraut033/jobsearch, then /plugin install jobsearch@jobsearch. Or set UDAAN_JOBSEARCH_DIR to its scripts folder.";

const NOTE =
  "The employer list behind this search is Berlin-centred (plus Arbeitnow for Germany), so other cities are thinly covered. Listings may have closed: confirm before applying.";

const SCRIPT = "search-jobs.mjs";
const MAX_WALK_DEPTH = 8;

/** Newest `.../jobsearch/**\/scripts/search-jobs.mjs` under the plugin cache. */
function findInPluginCache(): string | null {
  let best: { file: string; mtime: number } | null = null;
  const walk = (dir: string, depth: number) => {
    if (depth > MAX_WALK_DEPTH) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (
        entry.name === SCRIPT &&
        /\/jobsearch\/(?:.*\/)?scripts\/search-jobs\.mjs$/.test(
          full.replace(/\\/g, "/")
        )
      ) {
        const mtime = statSync(full).mtimeMs;
        if (!best || mtime > best.mtime) best = { file: full, mtime };
      }
    }
  };
  walk(path.join(homedir(), ".claude", "plugins", "cache"), 0);
  return (best as { file: string } | null)?.file ?? null;
}

function defaultScriptPath(): string | null {
  const dir = process.env.UDAAN_JOBSEARCH_DIR;
  if (dir) {
    const file = dir.endsWith(".mjs") ? dir : path.join(dir, SCRIPT);
    if (existsSync(file)) return file;
  }
  return findInPluginCache();
}

/** The CLI writes its JSON to a file under --out and prints that path; read it back. */
async function defaultRunSearch(argv: string[]): Promise<string> {
  const script = defaultScriptPath();
  if (!script) throw new Error(INSTALL_MESSAGE);
  const out = await mkdtemp(path.join(tmpdir(), "udaan-jobsearch-"));
  try {
    const { stdout } = await execFileAsync(
      process.execPath,
      [script, ...argv, `--out=${out}`],
      { timeout: 60_000, maxBuffer: 10 * 1024 * 1024 }
    );
    const file = stdout
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.endsWith(".json") && line.startsWith(out));
    // No file means the CLI had nothing to write ("0 jobs to show...").
    return file ? await readFile(file, "utf8") : stdout;
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

/** A BOOKMARKED job from what a search result tells us; the user fetches the full posting later. */
async function defaultCreateBookmark(
  input: BookmarkInput
): Promise<{ id: number }> {
  // Same rule as the bookmark flow in server.ts: a job without a profile is
  // invisible in the dashboard, so only auto-pick when there is exactly one.
  const profiles = await prisma.profile.findMany({ select: { id: true } });
  if (profiles.length > 1) {
    throw new Error(
      "Multiple profiles exist, so the bookmark would not show in the dashboard. Bookmark it with submit (parse_job, bookmark: true, profileId)."
    );
  }
  const jobDetails: JobDetailsJSON = {
    job: {
      job_title: input.title,
      job_role_category: null,
      seniority_level: null,
      employment_type: null,
      workplace_type: null,
      reposted_status: null,
      application_volume_indicator: null,
    },
    company: {
      company_name: input.company,
      company_industry: null,
      company_description: null,
      company_market_position: null,
      company_location_city: null,
      company_location_country: null,
      office_location_details: null,
    },
    location: {
      city: input.location,
      state_or_region: null,
      country: null,
      onsite_required: null,
    },
    responsibilities: {
      core_responsibilities: null,
      technical_responsibilities: null,
      collaboration_teams: null,
      architecture_responsibilities: null,
      performance_and_quality_expectations: null,
    },
    requirements: {
      required_experience_years: null,
      primary_technologies: null,
      programming_languages: null,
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
      backend_stack: null,
      database: null,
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
    raw_description: input.summary ?? "",
  };
  const { jobId } = await createJob({
    jobDetails,
    url: input.url,
    profileId: profiles[0]?.id,
    status: "BOOKMARKED",
  });
  return { id: jobId };
}

export const defaultJobSearchDeps: JobSearchDeps = {
  runSearch: defaultRunSearch,
  findJobByUrl,
  createBookmark: defaultCreateBookmark,
  scriptPath: defaultScriptPath,
};

/** The CLI only knows these `--since` windows. */
function sinceFor(days: number): string {
  return days <= 1 ? "24h" : days <= 3 ? "3d" : days <= 7 ? "7d" : "30d";
}

interface CliJob {
  title?: string | null;
  company?: string | null;
  location?: string | null;
  url?: string | null;
  language_fit?: string | null;
  posted?: string | null;
  summary?: string | null;
}

export interface SearchResult {
  title: string;
  company: string;
  location: string;
  url: string;
  germanFit?: string;
  postedAt?: string;
  summary?: string;
  tracked?: { jobId: number; status: string };
}

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : String(err);

export async function searchJobsTool(
  deps: JobSearchDeps,
  args: SearchJobsArgs
) {
  if (!deps.scriptPath()) return { error: INSTALL_MESSAGE };

  const limit = args.limit ?? 20;
  // `--key=value`, so a query that starts with "-" can never be read as a flag.
  const argv = [
    `--q=${args.query}`,
    ...(args.location ? [`--location=${args.location}`] : []),
    ...(args.days ? [`--since=${sinceFor(args.days)}`] : []),
    ...(args.myGerman ? [`--my-german=${args.myGerman}`] : []),
    `--limit=${limit}`,
    "--format=json",
  ];

  let jobs: CliJob[];
  try {
    const stdout = await deps.runSearch(argv);
    if (/^\s*0 jobs/.test(stdout)) {
      jobs = [];
    } else {
      const parsed = JSON.parse(stdout) as { jobs?: unknown };
      if (!Array.isArray(parsed.jobs)) throw new Error("no jobs list");
      jobs = parsed.jobs as CliJob[];
    }
  } catch (err) {
    return {
      error: `Job search failed or returned output that could not be read: ${errorMessage(err)}`,
    };
  }

  const results: SearchResult[] = [];
  for (const job of jobs.slice(0, limit)) {
    if (!job.url) continue;
    const tracked = await deps.findJobByUrl(job.url);
    results.push({
      title: job.title ?? "",
      company: job.company ?? "",
      location: job.location ?? "",
      url: job.url,
      ...(job.language_fit ? { germanFit: job.language_fit } : {}),
      ...(job.posted ? { postedAt: job.posted } : {}),
      ...(job.summary ? { summary: job.summary } : {}),
      ...(tracked
        ? { tracked: { jobId: tracked.id, status: tracked.status } }
        : {}),
    });
  }

  const saved: { url: string; jobId: number }[] = [];
  const notSaved: { url: string; reason: string }[] = [];
  for (const url of args.save ?? []) {
    const result = results.find((r) => r.url === url);
    if (!result) {
      notSaved.push({ url, reason: "Not in this search's results." });
    } else if (result.tracked) {
      saved.push({ url, jobId: result.tracked.jobId });
    } else {
      try {
        const created = await deps.createBookmark({
          url,
          title: result.title,
          company: result.company,
          location: result.location || null,
          summary: result.summary ?? null,
        });
        saved.push({ url, jobId: created.id });
      } catch (err) {
        notSaved.push({ url, reason: errorMessage(err) });
      }
    }
  }

  return {
    results,
    total: jobs.length,
    note: NOTE,
    ...(args.save ? { saved } : {}),
    ...(notSaved.length ? { notSaved } : {}),
  };
}
