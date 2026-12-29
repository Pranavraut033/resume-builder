// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  PLACEHOLDERS,
  REDACTED_FIELDS,
  redactResume,
  redactText,
  restoreResume,
  restoreText,
} from "@/mcp/redact";
import { buildServer, McpDeps, MCP_PURPOSES } from "@/mcp/server";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

vi.mock("@/actions/urlFetcher", () => ({
  fetchJobDescriptionFromUrl: vi
    .fn()
    .mockResolvedValue({ success: false, error: "offline" }),
}));

const EMAIL = "jamie.rivera@distinct-mail.test";
const PHONE = "+49 151 2345 6789";
const LOCATION = "Hauptstrasse 12, 10115 Berlin";
const DOB = "14.07.1987";
const NATIONALITY = "Utopian";
const WORK_PERMIT = "Blue Card Zeta";
const PHOTO = "data:image/png;base64,SECRETPHOTOBYTES";
const SECRETS = [
  EMAIL,
  PHONE,
  "+4915123456789",
  "15123456789",
  LOCATION,
  DOB,
  NATIONALITY,
  WORK_PERMIT,
  "SECRETPHOTOBYTES",
];

function makeResume(): ResumeJSON {
  return {
    header: {
      name: "Jamie Rivera",
      headline: "Backend Engineer",
      email: EMAIL,
      phone: PHONE,
      location: LOCATION,
      linkedin: "https://linkedin.com/in/jamie",
      github: "https://github.com/jamie",
      website: "https://jamie.dev",
      workAuthorization: WORK_PERMIT,
      nationality: NATIONALITY,
      dateOfBirth: DOB,
      photoDataUrl: PHOTO,
    },
    summary: `Backend engineer based at ${LOCATION}.`,
    experience: [],
    projects: [],
    skills: [],
    education: [],
    certifications: [],
    publications: null,
    languages: null,
    volunteer: null,
    awards: null,
    hobbies: null,
    sectionLayout: null,
  } as unknown as ResumeJSON;
}

// ── unit ─────────────────────────────────────────────────────────────────

describe("redactResume / restoreResume", () => {
  it("hides the seven fields and keeps name and links", () => {
    const resume = makeResume();
    const out = redactResume(resume);
    for (const field of REDACTED_FIELDS) {
      expect(out.header[field]).toBe(PLACEHOLDERS[field]);
    }
    expect(out.header.name).toBe("Jamie Rivera");
    expect(out.header.headline).toBe("Backend Engineer");
    expect(out.header.linkedin).toBe(resume.header.linkedin);
    expect(out.header.github).toBe(resume.header.github);
    expect(out.header.website).toBe(resume.header.website);
    expect(resume.header.phone).toBe(PHONE); // input not mutated
  });

  it("leaves null and empty values alone", () => {
    const resume = makeResume();
    resume.header.phone = null;
    resume.header.email = "";
    resume.header.dateOfBirth = null;
    const out = redactResume(resume);
    expect(out.header.phone).toBeNull();
    expect(out.header.email).toBe("");
    expect(out.header.dateOfBirth).toBeNull();
  });

  it("puts stored values back for placeholders and keeps real new values", () => {
    const stored = makeResume();
    const incoming = redactResume(stored);
    incoming.header.headline = "Staff Engineer";
    incoming.header.phone = "+1 555 0100";
    const out = restoreResume(incoming, stored);
    expect(out.header.headline).toBe("Staff Engineer");
    expect(out.header.phone).toBe("+1 555 0100");
    expect(out.header.email).toBe(EMAIL);
    expect(out.header.location).toBe(LOCATION);
    expect(out.header.dateOfBirth).toBe(DOB);
    expect(out.header.photoDataUrl).toBe(PHOTO);
  });

  it("turns a placeholder into null when nothing is stored", () => {
    const out = restoreResume(redactResume(makeResume()), null);
    expect(out.header.phone).toBeNull();
    expect(out.header.dateOfBirth).toBeNull();
    expect(out.header.email).toBe("");
  });
});

describe("redactText / restoreText", () => {
  const resume = makeResume();

  it("catches the phone written with spaces and without", () => {
    const text = `Call +49 151 2345 6789 or +4915123456789 now.`;
    const out = redactText(text, resume);
    expect(out).toBe(
      `Call ${PLACEHOLDERS.phone} or ${PLACEHOLDERS.phone} now.`
    );
  });

  it("catches email and location", () => {
    const out = redactText(`${EMAIL} / ${LOCATION}`, resume);
    expect(out).toBe(`${PLACEHOLDERS.email} / ${PLACEHOLDERS.location}`);
  });

  it("restoreText reverses redactText", () => {
    const text = `Write ${EMAIL}, call ${PHONE}, visit ${LOCATION}.`;
    expect(restoreText(redactText(text, resume), resume)).toBe(text);
  });
});

// ── boundary ─────────────────────────────────────────────────────────────

interface RegisteredTool {
  handler: (
    args: unknown,
    extra: unknown
  ) => Promise<{
    content: { text: string }[];
  }>;
  annotations?: { readOnlyHint?: boolean };
}

function setup(share: boolean, logCall = vi.fn().mockResolvedValue(undefined)) {
  const profile = makeResume();
  const job = {
    id: 1,
    role: "Staff Engineer",
    status: "APPLIED",
    company: { name: "Acme Inc" },
    details: undefined,
    url: "https://example.com/jobs/1",
    notes: `ping me on ${PHONE}`,
    profileId: 1,
  };
  const row = {
    contentJson: makeResume(),
    customizations: { ...DEFAULT_CUSTOMIZATION, id: 5 },
    atsAnalysis: null,
    fitCheck: null,
  };
  const letter = {
    contentText: `Dear team, reach me at ${PHONE} or ${EMAIL}.`,
    updatedAt: new Date("2026-01-01T10:00:00.000Z"),
    customizations: row.customizations,
  };
  const deps = {
    getShareContact: vi.fn().mockResolvedValue(share),
    getSetupState: vi.fn().mockResolvedValue({
      material: {
        startedAt: "2026-01-01T10:00:00.000Z",
        resume: {
          name: "cv.pdf",
          text: `Jamie, ${EMAIL}, ${PHONE}, developer`,
        },
        firstName: null,
        finishedJobId: null,
      },
      jobId: null,
    }),
    logCall,
    getJob: vi.fn().mockResolvedValue(job),
    getResumeByJobId: vi.fn(async () => row),
    getCoverLetterByJobId: vi.fn(async () => letter),
    getAllJob: vi.fn().mockResolvedValue([
      {
        ...job,
        createdAt: new Date(),
        updatedAt: new Date(),
        hiddenAt: null,
        resumeId: 1,
        coverLetterId: 1,
      },
    ]),
    getAllProfiles: vi.fn().mockResolvedValue([{ id: 1, label: "Jamie" }]),
    getProfileById: vi.fn(async () => ({
      ...structuredClone(profile),
      label: "Jamie",
    })),
    updateProfile: vi.fn(async (_id: number, next: ResumeJSON) => {
      Object.assign(profile, next);
      return { success: true };
    }),
    updateResume: vi.fn(async (_id: number, next: ResumeJSON) => {
      row.contentJson = next;
    }),
    updateCoverLetter: vi.fn(async (_id: number, text: string) => {
      letter.contentText = text;
      return { success: true };
    }),
    createProfile: vi.fn().mockResolvedValue({ id: 2 }),
    createJob: vi.fn().mockResolvedValue({ jobId: 2 }),
    findJobByUrl: vi.fn().mockResolvedValue(null),
    getResumeSnapshots: vi
      .fn()
      .mockResolvedValue([{ id: 9, label: "MCP edit", createdAt: new Date() }]),
    restoreResumeSnapshot: vi.fn().mockResolvedValue(undefined),
    getResumeRules: vi.fn().mockResolvedValue({}),
    fs: {
      homedir: () => "/home/jamie",
      mkdir: vi.fn().mockResolvedValue(undefined),
      writeNew: vi.fn().mockResolvedValue(true),
    },
    renderResumePdf: vi.fn().mockResolvedValue({
      bytes: new Uint8Array(),
      pages: 1,
      fontFallback: false,
    }),
  } as unknown as McpDeps;
  const tools = (
    buildServer(deps) as unknown as {
      _registeredTools: Record<string, RegisteredTool>;
    }
  )._registeredTools;
  const call = async (name: string, args: unknown = {}) =>
    (await tools[name].handler(args, {})).content[0].text;
  return { deps, tools, call, profile, row, letter, logCall };
}

// One entry per read tool; a read tool missing here fails the sweep loudly.
const READ_ARGS: Record<string, unknown[]> = {
  list_flows: [{}],
  get_setup: [{}],
  list_profiles: [{}],
  list_jobs: [{}],
  fetch_url: [{ url: "https://example.com" }],
  get_profile: [{ profileId: 1 }, {}],
  preview_profile_edit: [
    {
      profileId: 1,
      ops: [{ op: "replace", path: "/header/headline", value: "Lead" }],
    },
  ],
  get_job: [{ jobId: 1 }, { jobId: 1, full: true }],
  get_job_state: [{ jobId: 1, full: true }],
  get_cover_letter: [{ jobId: 1 }],
  list_versions: [{ jobId: 1 }],
  get_customization: [{ jobId: 1 }],
  get_resume_rules: [{ profileId: 1 }],
  get_prompt: MCP_PURPOSES.map((purpose) => ({
    purpose,
    jobId: 1,
    input: { jobDescription: "Build things.", userInput: "Make it shorter." },
  })),
};

async function sweep(share: boolean) {
  const { tools, call } = setup(share);
  const names = Object.entries(tools)
    .filter(([, tool]) => tool.annotations?.readOnlyHint)
    .map(([name]) => name);
  const out: string[] = [];
  for (const name of names) {
    const argSets = READ_ARGS[name];
    if (!argSets) throw new Error(`No sweep arguments for read tool ${name}`);
    for (const args of argSets) out.push(await call(name, args));
  }
  return { names, text: out.join("\n") };
}

describe("MCP boundary", () => {
  it("returns no contact detail from any read tool while sharing is off", async () => {
    const { names, text } = await sweep(false);
    expect(names.length).toBeGreaterThan(10);
    const flat = text.replace(/[\s-]/g, "");
    for (const secret of SECRETS) {
      expect(text, secret).not.toContain(secret);
      expect(flat, secret).not.toContain(secret.replace(/[\s-]/g, ""));
    }
  });

  it("returns the real values with sharing on (the sweep can see a leak)", async () => {
    const { text } = await sweep(true);
    for (const secret of [EMAIL, PHONE, LOCATION, DOB, "SECRETPHOTOBYTES"]) {
      // The photo is cut by toToolResult even when shared.
      if (secret === "SECRETPHOTOBYTES") continue;
      expect(text, secret).toContain(secret);
    }
  });

  it("flags whether placeholders are intentional", async () => {
    const hidden = JSON.parse(await setup(false).call("get_profile", {}));
    const shared = JSON.parse(await setup(true).call("get_profile", {}));
    expect(hidden.contactDetails).toBe("hidden");
    expect(shared.contactDetails).toBe("shared");
    expect(JSON.stringify(hidden)).toContain("[phone hidden]");
    expect(JSON.stringify(hidden)).toContain("Jamie Rivera");
  });

  it("keeps stored contact details when a redacted profile is sent back", async () => {
    const { call, profile } = setup(false);
    const placeholderOps = REDACTED_FIELDS.map((field) => ({
      op: "replace",
      path: `/header/${field}`,
      value: PLACEHOLDERS[field],
    }));
    const result = JSON.parse(
      await call("apply_profile_edit", {
        profileId: 1,
        confirm: true,
        ops: [
          ...placeholderOps,
          { op: "replace", path: "/header/headline", value: "Staff Engineer" },
        ],
      })
    );
    expect(result.persisted).toBe(true);
    expect(profile.header.phone).toBe(PHONE);
    expect(profile.header.email).toBe(EMAIL);
    expect(profile.header.location).toBe(LOCATION);
    expect(profile.header.dateOfBirth).toBe(DOB);
    expect(profile.header.photoDataUrl).toBe(PHOTO);
    expect(profile.header.headline).toBe("Staff Engineer");
  });

  it("keeps a genuinely new phone number the user typed", async () => {
    const { call, profile } = setup(false);
    await call("apply_profile_edit", {
      profileId: 1,
      confirm: true,
      ops: [{ op: "replace", path: "/header/phone", value: "+1 555 0100" }],
    });
    expect(profile.header.phone).toBe("+1 555 0100");
    expect(profile.header.email).toBe(EMAIL);
  });

  it("restores placeholders in a job resume and a cover letter on write", async () => {
    const { call, row, letter } = setup(false);
    await call("apply_resume_ops", {
      jobId: 1,
      ops: [{ op: "replace", path: "/header/phone", value: "[phone hidden]" }],
    });
    expect(row.contentJson.header.phone).toBe(PHONE);

    await call("set_cover_letter", {
      jobId: 1,
      overwrite: true,
      content: "Call [phone hidden] or write [email hidden].",
    });
    expect(letter.contentText).toBe(`Call ${PHONE} or write ${EMAIL}.`);
  });

  it("turns a placeholder into null when a profile is created", async () => {
    const { call, deps } = setup(false);
    // Nothing waiting from the first-run steps, so there is no real value.
    vi.mocked(deps.getSetupState).mockRejectedValue(new Error("none"));
    await call("create_profile", {
      profile: { ...redactResume(makeResume()), label: "New" },
    });
    const created = (deps.createProfile as ReturnType<typeof vi.fn>).mock
      .calls[0][1] as ResumeJSON;
    expect(created.header.phone).toBeNull();
    expect(created.header.dateOfBirth).toBeNull();
    expect(created.header.name).toBe("Jamie Rivera");
  });

  it("does not redact export_pdf", async () => {
    const { call, deps } = setup(false);
    const result = JSON.parse(
      await call("export_pdf", { jobId: 1, document: "resume" })
    );
    expect(result.pages).toBe(1);
    const resume = (deps.renderResumePdf as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as ResumeJSON;
    expect(resume.header.phone).toBe(PHONE);
  });
});

describe("call log", () => {
  it("writes one row per call with tool, size and redaction state", async () => {
    const { call, logCall } = setup(false);
    const text = await call("get_profile", {});
    expect(logCall).toHaveBeenCalledTimes(1);
    expect(logCall).toHaveBeenCalledWith(
      "get_profile",
      Buffer.byteLength(text),
      true
    );
  });

  it("logs shared calls as not redacted", async () => {
    const { call, logCall } = setup(true);
    await call("list_profiles", {});
    expect(logCall).toHaveBeenCalledWith(
      "list_profiles",
      expect.any(Number),
      false
    );
  });

  it("does not fail the call when logging throws", async () => {
    const { call, logCall } = setup(
      false,
      vi.fn().mockRejectedValue(new Error("db locked"))
    );
    const parsed = JSON.parse(await call("list_profiles", {}));
    expect(parsed).toEqual([{ profileId: 1, label: "Jamie" }]);
    expect(logCall).toHaveBeenCalledTimes(1);
  });

  it("logs a call that throws and still surfaces the error", async () => {
    const { call, logCall, deps } = setup(false);
    (deps.getJob as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("boom")
    );
    await expect(call("get_job", { jobId: 1 })).rejects.toThrow("boom");
    expect(logCall).toHaveBeenCalledWith("get_job", 0, true);
  });
});

// ── the rendered page (real renderer, not the mock above) ────────────────

describe("review prompts and the rendered PDF text", () => {
  async function reviewPrompt(share: boolean) {
    const { renderResumePdf } = await import("@/mcp/render");
    const { deps, call, row } = setup(share);
    // A built-in font and no (fake) photo, so the real renderer runs offline.
    row.contentJson.header.photoDataUrl = null;
    row.contentJson.summary = "Backend engineer who ships.";
    row.customizations = { ...row.customizations, fontFamily: "Helvetica" };
    (deps as { renderResumePdf: unknown }).renderResumePdf = renderResumePdf;
    return call("get_prompt", {
      purpose: "analyze_document",
      jobId: 1,
    });
  }

  it("carries the page text but none of the hidden details", async () => {
    const text = await reviewPrompt(false);
    expect(text).toContain("THE PDF THE READER OPENS");
    expect(text).toContain("Backend engineer who ships.");
    for (const secret of [DOB, NATIONALITY, WORK_PERMIT, EMAIL, LOCATION]) {
      expect(text, secret).not.toContain(secret);
    }
  }, 30_000);

  it("would show them with sharing on (so the check above is real)", async () => {
    const text = await reviewPrompt(true);
    expect(text).toContain(DOB);
  }, 30_000);
});
