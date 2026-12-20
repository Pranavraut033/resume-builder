import { describe, expect, it, vi } from "vitest";

import { FLOW_CATALOG, nextPurposeFor } from "@/mcp/flows";
import { guardProfileAudit } from "@/mcp/guards";
import {
  getPromptTool,
  McpDeps,
  MCP_PURPOSES,
  submitTool,
  updateJobTool,
} from "@/mcp/server";
import { ResumeJSON } from "@/types/resume";

const profile = (): ResumeJSON & { label: string } => ({
  label: "Default",
  header: {
    name: "Jamie Rivera",
    headline: "Backend Engineer",
    email: "jamie@example.com",
    phone: null,
    location: "Berlin",
    linkedin: null,
    github: null,
    website: null,
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl: null,
  },
  summary: "Backend engineer for payment systems.",
  experience: [
    {
      company: "Acme Corp",
      role: "Senior Engineer",
      startDate: "2017-06",
      endDate: null,
      description: "Billing.",
      achievements: ["Responsible for the billing service", "Cut latency 40%"],
    },
  ],
  projects: [],
  skills: [{ name: "Kafka", category: null, tier: null }],
  education: [],
  certifications: [],
  publications: null,
  languages: null,
  volunteer: null,
  awards: null,
  hobbies: null,
  sectionLayout: null,
});

function makeDeps(stored: ReturnType<typeof profile> | null = profile()) {
  const getProfileById = vi.fn().mockResolvedValue(stored);
  const updateJobReaderPersona = vi.fn().mockResolvedValue({ success: true });
  const deps = {
    getProfileById,
    updateJobReaderPersona,
    getJob: vi.fn().mockResolvedValue({ id: 5 }),
    getResumeByJobId: vi.fn(),
  } as unknown as McpDeps;
  return { deps, getProfileById, updateJobReaderPersona };
}

const aiResult = {
  findings: [
    {
      path: "/experience/0/achievements/0",
      severity: "warning",
      title: "Duty without an outcome",
      detail: "Says what the job was, not what changed.",
      question: "What did you improve in the billing service?",
      suggestion: "Ran the billing service for 12 clients",
    },
    {
      path: "/experience/9/achievements/0",
      severity: "info",
      title: "Nowhere",
      detail: "Does not exist.",
    },
  ],
};

describe("audit_profile flow", () => {
  it("is a single-purpose flow in the catalog and an MCP purpose, with no next step", () => {
    expect(MCP_PURPOSES).toContain("audit_profile");
    expect(FLOW_CATALOG.find((f) => f.name === "audit_profile")).toMatchObject({
      purposes: ["audit_profile"],
    });
    expect(nextPurposeFor("audit_profile")).toBeNull();
  });

  it("says to ask one at a time and to confirm before writing", () => {
    const text = FLOW_CATALOG.find(
      (f) => f.name === "audit_profile"
    )!.description;
    expect(text).toContain("one at a time");
    expect(text).toContain("preview_profile_edit");
    expect(text).toContain("apply_profile_edit");
    expect(text).toContain("never apply a change the user has not confirmed");
  });

  it("get_prompt reads the profile by profileId and lists what code already found", async () => {
    const { deps, getProfileById } = makeDeps();
    const prompt = await getPromptTool(deps, {
      purpose: "audit_profile",
      input: { profileId: 3 },
    });
    expect(getProfileById).toHaveBeenCalledWith(3);
    expect(prompt.next).toBeNull();
    expect(prompt.userPrompt).toContain(
      '/experience/0/achievements/0: "Responsible for the billing service"'
    );
    expect(prompt.userPrompt).toContain("ALREADY FOUND BY CODE");
    expect(prompt.userPrompt).toContain(
      "/header/phone: Phone number is missing"
    );
    expect(prompt.systemPrompt).toContain("Never invent a fact");
    expect(prompt.outputSchema).toBeTruthy();
  });

  it("get_prompt falls back to the first profile and fails clearly with none", async () => {
    const first = makeDeps();
    await getPromptTool(first.deps, { purpose: "audit_profile" });
    expect(first.getProfileById).toHaveBeenCalledWith(null);

    await expect(
      getPromptTool(makeDeps(null).deps, { purpose: "audit_profile" })
    ).rejects.toThrow("No base profile");
  });

  it("submit returns code findings first, drops unresolved paths and unbacked suggestions, writes nothing", async () => {
    const { deps } = makeDeps();
    const result = await submitTool(deps, {
      purpose: "audit_profile",
      result: aiResult,
      input: { profileId: 3 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.next).toBeNull();
    expect(result).not.toHaveProperty("draftId");
    const findings = result.findings!;
    expect(findings[0].source).toBe("code");
    const ai = findings.filter((f) => f.source === "ai");
    expect(ai).toHaveLength(1);
    expect(ai[0]).not.toHaveProperty("suggestion");
    expect(ai[0].question).toBe("What did you improve in the billing service?");
    expect(result.skipped).toHaveLength(2);
    expect(findings.indexOf(ai[0])).toBe(findings.length - 1);
  });

  it("submit rejects a result that does not match the schema, and more than 12 findings", async () => {
    const { deps } = makeDeps();
    const bad = await submitTool(deps, {
      purpose: "audit_profile",
      result: { findings: [{ path: "/summary" }] },
    });
    expect(bad.ok).toBe(false);
    const finding = {
      path: "/summary",
      severity: "info",
      title: "t",
      detail: "d",
    };
    const tooMany = await submitTool(deps, {
      purpose: "audit_profile",
      result: { findings: Array.from({ length: 13 }, () => finding) },
    });
    expect(tooMany.ok).toBe(false);
  });

  it("guardProfileAudit throws on a schema failure", () => {
    expect(() => guardProfileAudit(profile(), { findings: "x" })).toThrow();
  });
});

describe("update_job readerPersona", () => {
  const persona = {
    role: "hr_screener",
    seniority: "HR generalist",
    scansFor: ["Deutsch C1"],
    putOffBy: [],
    tone: "formal",
    language: "de",
    evidence: [],
  };

  it("saves a valid persona, clears with null, and rejects an invalid role", async () => {
    const { deps, updateJobReaderPersona } = makeDeps();
    const saved = await updateJobTool(deps, {
      jobId: 5,
      readerPersona: persona as never,
    });
    expect(saved).toMatchObject({ ok: true });
    expect(updateJobReaderPersona).toHaveBeenCalledWith(5, persona);

    await updateJobTool(deps, { jobId: 5, readerPersona: null });
    expect(updateJobReaderPersona).toHaveBeenLastCalledWith(5, null);

    updateJobReaderPersona.mockClear();
    const bad = await updateJobTool(deps, {
      jobId: 5,
      readerPersona: { ...persona, role: "ceo" } as never,
    });
    expect(bad).toHaveProperty("error");
    expect(updateJobReaderPersona).not.toHaveBeenCalled();
  });
});
