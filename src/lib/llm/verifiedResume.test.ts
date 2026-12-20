import { LLMProvider } from "@pranavraut033/llm-core";
import { describe, expect, it } from "vitest";

import { ProviderType, ResumePromptInput } from "@/types/llm";
import { JobDetailsJSON, ResumeJSON } from "@/types/resume";

import {
  checkResumeHallucinations,
  correctResume,
  generateVerifiedResume,
  ResumeFactFlag,
  VerifiedResumeDeps,
} from "./verifiedResume";

import type { LLMUsageInfo } from "@pranavraut033/llm-core";

const usage: LLMUsageInfo = {
  promptTokens: 10,
  completionTokens: 5,
  totalTokens: 15,
  provider: ProviderType.CUSTOM,
  model: "test-model",
  purpose: "generate_text",
};

const baseProfile = {
  header: { headline: "Engineer" },
  summary: "Base summary",
  experience: [{ company: "Acme", role: "Eng", achievements: ["did a thing"] }],
  skills: [{ name: "React" }],
} as unknown as ResumeJSON;

const tailored = {
  ...baseProfile,
  summary: "Tailored summary",
} as unknown as ResumeJSON;

const jobDetails = {} as unknown as JobDetailsJSON;

const input: ResumePromptInput = {
  baseProfile,
  jobDetails,
  atsAnalysis: null,
};

// fake provider — never touched because deps are injected
const provider = {} as unknown as LLMProvider;

function makeDeps(
  flags: ResumeFactFlag[],
  scores: [number, number]
): { deps: VerifiedResumeDeps; correctCalls: () => number } {
  let correctCalls = 0;
  let scoreCalls = 0;
  const deps: VerifiedResumeDeps = {
    generateResume: async () => ({ result: tailored, usage }),
    checkResumeHallucinations: async () => ({ flags, usage }),
    correctResume: async () => {
      correctCalls++;
      return { result: { ...tailored, summary: "Corrected summary" }, usage };
    },
    scoreResume: () => ({ score: scores[scoreCalls++] ?? 0 }),
  };
  return {
    deps,
    correctCalls: () => correctCalls,
  };
}

describe("generateVerifiedResume", () => {
  it("makes no corrective pass when the first fact-check is clean", async () => {
    const { deps, correctCalls } = makeDeps([], [50, 50]);

    const result = await generateVerifiedResume(
      provider,
      input,
      { model: "m" },
      deps
    );

    expect(correctCalls()).toBe(0);
    expect(result.result).toBe(tailored);
    expect(result.flags).toEqual([]);
  });

  it("runs exactly one corrective pass when flags are found, no loop", async () => {
    const flag: ResumeFactFlag = {
      field: "summary",
      claim: "led a team of 50",
      issue: "not in base profile",
    };
    const { deps, correctCalls } = makeDeps([flag], [40, 70]);

    const result = await generateVerifiedResume(
      provider,
      input,
      { model: "m" },
      deps
    );

    expect(correctCalls()).toBe(1);
    expect(result.result.summary).toBe("Corrected summary");
    expect(result.flags).toEqual([flag]);
  });

  it("reports before/after ATS delta and merges usage from all LLM calls", async () => {
    const { deps } = makeDeps([], [40, 75]);

    const result = await generateVerifiedResume(
      provider,
      input,
      { model: "m" },
      deps
    );

    expect(result.atsBefore).toBe(40);
    expect(result.atsAfter).toBe(75);
    // generateResume + checkResumeHallucinations, each 10 prompt tokens
    expect(result.usage.promptTokens).toBe(20);
  });
});

describe("checking and correcting only what tailoring changed", () => {
  const role = (company: string, achievements: string[]) => ({
    company,
    role: "Engineer",
    startDate: "2020",
    endDate: null,
    description: "",
    achievements,
  });
  const base = {
    header: {
      name: "Jane",
      headline: "Engineer",
      email: "j@example.com",
      phone: null,
      location: null,
      linkedin: null,
      github: null,
      website: null,
      workAuthorization: null,
      nationality: null,
      dateOfBirth: null,
      photoDataUrl: null,
    },
    summary: "Base summary",
    experience: [
      role("Newest", ["Built A"]),
      role("Dropped", ["Built B"]),
      role("Oldest", ["Built C", "Built D"]),
    ],
    projects: [],
    skills: [{ name: "React", category: null, tier: null }],
    education: [],
    certifications: [],
    publications: null,
    languages: null,
    volunteer: null,
    awards: null,
    hobbies: null,
    sectionLayout: null,
  } as ResumeJSON;
  // The middle role is gone, so "Oldest" is experience[1] here and [2] in base.
  const edited: ResumeJSON = {
    ...base,
    experience: [
      base.experience[0],
      role("Oldest", ["Led a team of 50", "Built C"]),
    ],
    skills: [...base.skills, { name: "Kafka", category: null, tier: null }],
  };

  function fakeProvider(result: unknown) {
    const prompts: string[] = [];
    const llm = {
      runStructuredLLM: async (prompt: { userPrompt: string }) => {
        prompts.push(prompt.userPrompt);
        return { result, usage };
      },
    } as unknown as LLMProvider;
    return { llm, prompts };
  }

  it("makes no call when nothing changed or entries were only dropped", async () => {
    const { llm, prompts } = fakeProvider({ flags: [] });

    const { flags, usage: spent } = await checkResumeHallucinations(
      llm,
      {
        baseProfile: base,
        tailored: { ...base, experience: [base.experience[0]] },
      },
      { model: "m" }
    );

    expect(prompts).toHaveLength(0);
    expect(flags).toEqual([]);
    expect(spent).toBeNull();
  });

  it("sends only new text to check, and ignores flags on unchanged fields", async () => {
    const real = { field: "experience[1]", claim: "team of 50", issue: "new" };
    const { llm, prompts } = fakeProvider({
      flags: [
        { ...real, field: "experience[1].achievements[0]" },
        { field: "summary", claim: "x", issue: "y" },
      ],
    });

    const { flags } = await checkResumeHallucinations(
      llm,
      { baseProfile: base, tailored: edited },
      { model: "m" }
    );

    const changed = prompts[0].split("CHANGED FIELDS:")[1];
    expect(changed).toContain("experience[1]: Engineer @ Oldest");
    expect(changed).toContain("Led a team of 50");
    expect(changed).toContain("skills: Kafka");
    expect(changed).not.toContain("Built C");
    expect(changed).not.toContain("Newest");
    expect(flags).toEqual([real]);
  });

  it("applies a correction to flagged fields only, by tailored index", async () => {
    const { llm } = fakeProvider({
      headline: null,
      summary: "Sneaky rewrite",
      skills: null,
      experience: [
        { index: 0, description: null, achievements: ["Sneaky"] },
        { index: 1, description: null, achievements: ["Built D", "Built C"] },
      ],
      projects: [],
      drop: {
        experience: [1],
        projects: [],
        certifications: [],
        education: [],
      },
    });

    const { result } = await correctResume(
      llm,
      { baseProfile: base, tailored: edited },
      [{ field: "experience[1]", claim: "team of 50", issue: "new" }],
      { model: "m" }
    );

    expect(result).toEqual({
      ...edited,
      experience: [
        edited.experience[0],
        role("Oldest", ["Built D", "Built C"]),
      ],
    });
  });
});
