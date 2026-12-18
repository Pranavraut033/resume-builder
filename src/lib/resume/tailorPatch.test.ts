import { describe, expect, it } from "vitest";

import { ResumeJSON } from "@/types/resume";

import {
  applyTailorPatch,
  resumeToIndexedText,
  TailorPatch,
} from "./tailorPatch";

const PHOTO = "data:image/png;base64,PHOTODATA";

const role = (company: string, startDate: string, endDate: string | null) => ({
  company,
  role: "Engineer",
  startDate,
  endDate,
  description: "",
  achievements: [`${company} one`, `${company} two`],
});

const cert = (name: string) => ({ name, issuer: "X", date: "2020", url: null });

const base: ResumeJSON = {
  header: {
    name: "Jamie",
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
    photoDataUrl: PHOTO,
  },
  summary: "Base summary.",
  experience: [
    role("Acme", "2021-01", null),
    role("Beta", "2018-01", "2020-12"),
    role("Gamma", "2005-01", "2007-12"),
  ],
  projects: [],
  skills: [{ name: "Docker", category: "Tools", tier: null }],
  education: [
    {
      institution: "TU",
      degree: "MSc",
      field: "CS",
      startDate: "2010",
      endDate: "2012",
      gpa: null,
      description: null,
    },
  ],
  certifications: [cert("A"), cert("B"), cert("C")],
  publications: null,
  languages: null,
  volunteer: null,
  awards: null,
  hobbies: null,
  sectionLayout: { order: ["header"], hidden: [], custom: [], columns: {} },
};

const patch = (overrides: Partial<TailorPatch> = {}): TailorPatch => ({
  headline: null,
  summary: null,
  experience: [],
  skills: null,
  projects: [],
  drop: {
    experience: [],
    projects: [],
    certifications: [],
    education: [],
    hobbies: [],
  },
  ...overrides,
});

const drop = (overrides: Partial<TailorPatch["drop"]>) =>
  patch({ drop: { ...patch().drop, ...overrides } });

describe("applyTailorPatch", () => {
  it("returns the base unchanged for an empty patch, even with a profile's extra label key", () => {
    const profile = { ...base, label: "Main" } as ResumeJSON;
    expect(applyTailorPatch(profile, patch())).toEqual(base);
  });

  it("applies edits and drops against base indices, keeping photo, contact and layout", () => {
    const result = applyTailorPatch({ ...base, label: "Main" } as ResumeJSON, {
      ...drop({ experience: [2], certifications: [0, 2] }),
      headline: "Senior Backend Engineer",
      summary: "New summary.",
      experience: [
        { index: 1, description: null, achievements: ["Beta two", "Beta one"] },
      ],
      skills: [{ name: "Docker", category: "Tools", tier: "primary" }],
    });

    expect(result.header).toEqual({
      ...base.header,
      headline: "Senior Backend Engineer",
    });
    expect(result.summary).toBe("New summary.");
    expect(result.experience.map((e) => e.company)).toEqual(["Acme", "Beta"]);
    expect(result.experience[0]).toEqual(base.experience[0]);
    expect(result.experience[1].achievements).toEqual(["Beta two", "Beta one"]);
    expect(result.certifications.map((c) => c.name)).toEqual(["B"]);
    expect(result.skills[0].tier).toBe("primary");
    expect(result.sectionLayout).toEqual(base.sectionLayout);
  });

  it("skips bad indices without blocking the valid changes", () => {
    const result = applyTailorPatch(base, {
      ...drop({ certifications: [9, -1, 1] }),
      experience: [
        { index: 7, description: null, achievements: ["Invented"] },
        { index: 0, description: null, achievements: ["Acme two"] },
      ],
      projects: [{ index: 0, description: "Invented" }],
    });

    expect(result.experience[0].achievements).toEqual(["Acme two"]);
    expect(result.experience).toHaveLength(3);
    expect(result.projects).toEqual([]);
    expect(result.certifications.map((c) => c.name)).toEqual(["A", "C"]);
  });

  it("never drops the most recent role, even when it isn't listed first", () => {
    const reversed = { ...base, experience: [...base.experience].reverse() };
    const result = applyTailorPatch(reversed, drop({ experience: [0, 1, 2] }));
    expect(result.experience.map((e) => e.company)).toEqual(["Acme"]);
  });

  it("never empties a section or clears or backfills text", () => {
    const result = applyTailorPatch(base, {
      ...drop({ education: [0], certifications: [0, 1, 2] }),
      headline: "",
      summary: " ",
      skills: [],
      experience: [{ index: 0, description: "Backfilled", achievements: [] }],
    });
    expect(result).toEqual(base);
  });

  it("drops hobbies by index, and dropping all of them leaves an empty list", () => {
    const withHobbies = { ...base, hobbies: ["Chess", "Walking", "Reading"] };
    expect(
      applyTailorPatch(withHobbies, drop({ hobbies: [1] })).hobbies
    ).toEqual(["Chess", "Reading"]);
    expect(
      applyTailorPatch(withHobbies, drop({ hobbies: [0, 1, 2] })).hobbies
    ).toEqual([]);
  });

  it("names the broken field when the base itself is invalid", () => {
    const broken = { ...base, summary: undefined } as unknown as ResumeJSON;
    expect(() => applyTailorPatch(broken, patch())).toThrow(/summary/);
  });
});

describe("resumeToIndexedText", () => {
  it("shows what tailoring edits and leaves out the photo and contact details", () => {
    const text = resumeToIndexedText(base);
    expect(text).toContain("headline: Backend Engineer");
    expect(text).toContain("Docker | Tools");
    expect(text).toContain("experience[1] Engineer @ Beta");
    expect(resumeToIndexedText({ ...base, hobbies: ["Chess"] })).toContain(
      "hobbies[0] Chess"
    );
    expect(text).not.toContain("PHOTODATA");
    expect(text).not.toContain("jamie@example.com");
  });
});
