import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  jobListing: { findMany: vi.fn() },
  job: { findMany: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { getOpenListings } from "@/lib/db/listing";
import { getDraft } from "@/mcp/draft";
import {
  dismissOpportunitiesTool,
  getPromptTool,
  listOpportunitiesTool,
  McpDeps,
} from "@/mcp/server";

const URL = "https://www.linkedin.com/jobs/view/1";

function listing(id: number, title: string, location: string | null = null) {
  return { id, title, companyName: "Acme", location, url: `${URL}${id}` };
}

function makeDeps(listings: ReturnType<typeof listing>[] = []) {
  return {
    getOpenListings: vi.fn().mockResolvedValue(listings),
    getListingUrl: vi.fn().mockResolvedValue(URL),
    setListingsHidden: vi.fn().mockResolvedValue(2),
    fetchJobDescription: vi
      .fn()
      .mockResolvedValue({ success: true, content: "Backend role at Acme" }),
    getJob: vi.fn(),
    getResumeByJobId: vi.fn(),
  } as unknown as McpDeps;
}

const ids = ({ rows }: { rows: string }) =>
  rows
    .split("\n")
    .slice(1)
    .map((row) => Number(row.split("\t")[0]));

describe("list_opportunities", () => {
  it("excludes whole words only and includes parts of compound words", async () => {
    const deps = makeDeps([
      listing(1, "Software Engineer (Intern)"),
      listing(2, "International Sales Engineer"),
      listing(3, "Softwareentwickler (m/w/d)"),
      listing(4, "Werkstudent:in Softwareentwickler"),
      listing(5, "Praktikant für Überwachung"),
    ]);
    expect(
      ids(await listOpportunitiesTool(deps, { exclude: ["intern"] }))
    ).toEqual([2, 3, 4, 5]);
    expect(
      ids(
        await listOpportunitiesTool(deps, {
          include: ["Entwickler"],
          exclude: ["werkstudent"],
        })
      )
    ).toEqual([3]);
  });

  it("treats regex characters in an excluded term literally", async () => {
    const deps = makeDeps([
      listing(1, "C++ Developer"),
      listing(2, "C Developer"),
    ]);
    expect(
      ids(await listOpportunitiesTool(deps, { exclude: ["C++", " "] }))
    ).toEqual([2]);
  });

  it("filters by location but keeps listings without one", async () => {
    const deps = makeDeps([
      listing(1, "A", "Berlin, Germany"),
      listing(2, "B", "Mumbai"),
      listing(3, "C"),
    ]);
    expect(
      ids(await listOpportunitiesTool(deps, { locations: ["berlin"] }))
    ).toEqual([1, 3]);
  });

  it("pages while total counts every match", async () => {
    const deps = makeDeps([1, 2, 3].map((id) => listing(id, "Dev")));
    const result = await listOpportunitiesTool(deps, { limit: 1, offset: 1 });
    expect(result.total).toBe(3);
    expect(ids(result)).toEqual([2]);
  });

  it("keeps one row per listing when a title holds tabs or newlines", async () => {
    const deps = makeDeps([listing(1, "Dev\n99\tFake", "Berlin")]);
    const { rows } = await listOpportunitiesTool(deps);
    expect(rows).toBe(
      "id\ttitle\tcompany\tlocation\n1\tDev 99 Fake\tAcme\tBerlin"
    );
  });
});

describe("dismiss_opportunities", () => {
  it("hides, and restores when asked", async () => {
    const deps = makeDeps();
    expect(await dismissOpportunitiesTool(deps, { ids: [1, 2] })).toEqual({
      dismissed: 2,
    });
    expect(deps.setListingsHidden).toHaveBeenLastCalledWith([1, 2], true);
    expect(
      await dismissOpportunitiesTool(deps, { ids: [1, 2], restore: true })
    ).toEqual({ restored: 2 });
    expect(deps.setListingsHidden).toHaveBeenLastCalledWith([1, 2], false);
  });
});

describe("get_prompt with input.opportunityId", () => {
  it("fetches the listing's url and keeps it on the draft", async () => {
    const deps = makeDeps();
    const { draftId } = await getPromptTool(deps, {
      purpose: "parse_job",
      input: { opportunityId: 7 },
    });
    expect(deps.getListingUrl).toHaveBeenCalledWith(7);
    expect(deps.fetchJobDescription).toHaveBeenCalledWith(URL);
    expect(getDraft(draftId)).toMatchObject({
      url: URL,
      sourceText: "Backend role at Acme",
    });
  });

  it("keeps the url when the user pasted the posting", async () => {
    const deps = makeDeps();
    const { draftId } = await getPromptTool(deps, {
      purpose: "parse_job",
      input: { opportunityId: 7, jobDescription: "Pasted posting" },
    });
    expect(deps.fetchJobDescription).not.toHaveBeenCalled();
    expect(getDraft(draftId)).toMatchObject({
      url: URL,
      sourceText: "Pasted posting",
    });
  });

  it("rejects an unknown id", async () => {
    const deps = makeDeps();
    vi.mocked(deps.getListingUrl).mockResolvedValue(null);
    await expect(
      getPromptTool(deps, { purpose: "parse_job", input: { opportunityId: 7 } })
    ).rejects.toThrow("No opportunity found with id 7");
  });
});

describe("getOpenListings", () => {
  beforeEach(() => vi.clearAllMocks());

  it("leaves out listings already saved under a url with tracking params", async () => {
    prismaMock.jobListing.findMany.mockResolvedValue([
      listing(1, "Saved"),
      listing(2, "Open"),
    ]);
    prismaMock.job.findMany.mockResolvedValue([
      { url: "https://www.linkedin.com/comm/jobs/view/11/?trackingId=x" },
    ]);
    const open = await getOpenListings(new Date(0));
    expect(open.map((l) => l.id)).toEqual([2]);
  });
});
