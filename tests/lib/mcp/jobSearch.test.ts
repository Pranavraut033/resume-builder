import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/job", () => ({
  createJob: vi.fn(),
  findJobByUrl: vi.fn(),
}));

import {
  searchJobsTool,
  SearchJobsInput,
  type JobSearchDeps,
} from "@/mcp/jobSearch";

const job = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `id-${n}`,
  title: `Role ${n}`,
  company: `Co ${n}`,
  location: "Berlin",
  url: `https://jobs.example.com/${n}`,
  ...extra,
});

const cliOutput = (...jobs: unknown[]) =>
  JSON.stringify({ meta: { count: jobs.length }, jobs });

function makeDeps(
  stdout: string | Error,
  overrides: Partial<JobSearchDeps> = {}
): JobSearchDeps {
  return {
    runSearch: vi.fn(async () => {
      if (stdout instanceof Error) throw stdout;
      return stdout;
    }),
    findJobByUrl: vi.fn(async () => null),
    createBookmark: vi.fn(async () => ({ id: 900 })),
    scriptPath: () => "/plugins/jobsearch/scripts/search-jobs.mjs",
    ...overrides,
  };
}

describe("searchJobsTool", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns the install message, without running anything, when the plugin is missing", async () => {
    const deps = makeDeps(cliOutput(), { scriptPath: () => null });
    const result = await searchJobsTool(deps, { query: "engineer" });
    expect(result).toEqual({
      error:
        "Job search needs the free jobsearch plugin. Install it in Claude Code with: /plugin marketplace add Pranavraut033/jobsearch, then /plugin install jobsearch@jobsearch. Or set UDAAN_JOBSEARCH_DIR to its scripts folder.",
    });
    expect(deps.runSearch).not.toHaveBeenCalled();
  });

  it("builds the exact argv for a full input", async () => {
    const deps = makeDeps(cliOutput());
    await searchJobsTool(deps, {
      query: "data engineer|analyst",
      location: "Berlin",
      days: 5,
      myGerman: "B1",
      limit: 10,
    });
    expect(deps.runSearch).toHaveBeenCalledWith([
      "--q=data engineer|analyst",
      "--location=Berlin",
      "--since=7d",
      "--my-german=B1",
      "--limit=10",
      "--format=json",
    ]);
  });

  it("uses defaults and a flag-safe query for a minimal input", async () => {
    const deps = makeDeps(cliOutput());
    await searchJobsTool(deps, { query: "--out /etc" });
    expect(deps.runSearch).toHaveBeenCalledWith([
      "--q=--out /etc",
      "--limit=20",
      "--format=json",
    ]);
  });

  it.each([
    [1, "24h"],
    [2, "3d"],
    [3, "3d"],
    [4, "7d"],
    [8, "30d"],
    [30, "30d"],
  ])("rounds days=%i up to the %s window", async (days, since) => {
    const deps = makeDeps(cliOutput());
    await searchJobsTool(deps, { query: "x", days });
    expect(
      (deps.runSearch as ReturnType<typeof vi.fn>).mock.calls[0][0]
    ).toContain(`--since=${since}`);
  });

  it("maps CLI rows, marks tracked ones and carries the note", async () => {
    const deps = makeDeps(
      cliOutput(
        job(1, {
          language_fit: "fits",
          posted: "2026-12-01T00:00:00.000Z",
          summary: "Build things.",
        }),
        job(2)
      ),
      {
        findJobByUrl: vi.fn(async (url: string) =>
          url.endsWith("/2") ? { id: 7, status: "APPLIED" } : null
        ),
      }
    );
    const result = await searchJobsTool(deps, { query: "x" });
    expect(result).toMatchObject({
      total: 2,
      results: [
        {
          title: "Role 1",
          company: "Co 1",
          location: "Berlin",
          url: "https://jobs.example.com/1",
          germanFit: "fits",
          postedAt: "2026-12-01T00:00:00.000Z",
          summary: "Build things.",
        },
        {
          url: "https://jobs.example.com/2",
          tracked: { jobId: 7, status: "APPLIED" },
        },
      ],
    });
    const { results, note } = result as unknown as {
      results: Record<string, unknown>[];
      note: string;
    };
    expect(results[0]).not.toHaveProperty("tracked");
    expect(results[1]).not.toHaveProperty("germanFit");
    expect(note).toMatch(/Berlin-centred/);
  });

  it("caps results at limit but reports how many the search found", async () => {
    const deps = makeDeps(cliOutput(job(1), job(2), job(3)));
    const result = (await searchJobsTool(deps, { query: "x", limit: 2 })) as {
      results: unknown[];
      total: number;
    };
    expect(result.results).toHaveLength(2);
    expect(result.total).toBe(3);
  });

  it("treats the CLI's '0 jobs to show' as an empty result, not an error", async () => {
    const deps = makeDeps(
      "0 jobs to show. Try fewer filters or more sources.\n"
    );
    const result = await searchJobsTool(deps, { query: "x" });
    expect(result).toMatchObject({ results: [], total: 0 });
    expect(result).not.toHaveProperty("error");
  });

  it("bookmarks only urls from this call's results", async () => {
    const deps = makeDeps(cliOutput(job(1), job(2)));
    const result = await searchJobsTool(deps, {
      query: "x",
      save: ["https://jobs.example.com/2", "https://evil.example.com/other"],
    });
    expect(deps.createBookmark).toHaveBeenCalledTimes(1);
    expect(deps.createBookmark).toHaveBeenCalledWith({
      url: "https://jobs.example.com/2",
      title: "Role 2",
      company: "Co 2",
      location: "Berlin",
      summary: null,
    });
    expect(result).toMatchObject({
      saved: [{ url: "https://jobs.example.com/2", jobId: 900 }],
      notSaved: [{ url: "https://evil.example.com/other" }],
    });
  });

  it("does not create a second bookmark for a url that is already tracked", async () => {
    const deps = makeDeps(cliOutput(job(1)), {
      findJobByUrl: vi.fn(async () => ({ id: 5, status: "BOOKMARKED" })),
    });
    const result = await searchJobsTool(deps, {
      query: "x",
      save: ["https://jobs.example.com/1"],
    });
    expect(deps.createBookmark).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      saved: [{ url: "https://jobs.example.com/1", jobId: 5 }],
    });
  });

  it("reports a failing bookmark per url instead of throwing", async () => {
    const deps = makeDeps(cliOutput(job(1)), {
      createBookmark: vi.fn(async () => {
        throw new Error("Multiple profiles exist");
      }),
    });
    const result = await searchJobsTool(deps, {
      query: "x",
      save: ["https://jobs.example.com/1"],
    });
    expect(result).toMatchObject({
      saved: [],
      notSaved: [
        {
          url: "https://jobs.example.com/1",
          reason: "Multiple profiles exist",
        },
      ],
    });
  });

  it.each([
    ["not json at all", "Segmentation fault"],
    ["json without a jobs list", JSON.stringify({ meta: {} })],
    ["a CLI that failed", new Error("Command failed: timed out")],
  ])("returns an error result, not a throw, for %s", async (_name, stdout) => {
    const deps = makeDeps(stdout);
    const result = await searchJobsTool(deps, { query: "x" });
    expect(result).toHaveProperty("error");
    expect((result as { error: string }).error).toMatch(/Job search failed/);
  });
});

describe("SearchJobsInput", () => {
  it("accepts the documented shape and rejects an out-of-range limit or level", () => {
    expect(
      SearchJobsInput.safeParse({ query: "x", limit: 50, myGerman: "C2" })
        .success
    ).toBe(true);
    expect(SearchJobsInput.safeParse({ query: "x", limit: 51 }).success).toBe(
      false
    );
    expect(
      SearchJobsInput.safeParse({ query: "x", myGerman: "D1" }).success
    ).toBe(false);
  });
});
