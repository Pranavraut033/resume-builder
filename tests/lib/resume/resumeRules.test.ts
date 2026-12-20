import { describe, expect, it } from "vitest";

import {
  applyTailorPatch,
  splitSentences,
  TailorPatch,
} from "@/lib/resume/tailorPatch";
import { ResumeJSON, Skill } from "@/types/resume";
import { parseResumeRules, ResumeRules } from "@/types/resumeRules";

const project = (name: string) => ({
  name,
  description: `${name} description`,
  technologies: [],
  url: null,
  startDate: null,
  endDate: null,
});

const skill = (
  name: string,
  category: string | null,
  tier: Skill["tier"] = "secondary"
): Skill => ({ name, category, tier });

function makeResume(overrides: Partial<ResumeJSON> = {}): ResumeJSON {
  return {
    header: {
      name: "Jamie Rivera",
      headline: "Backend Engineer",
      email: "jamie@example.com",
      phone: "555-0100",
      location: "Austin, TX",
      linkedin: "linkedin.com/in/jamie",
      github: null,
      website: null,
      workAuthorization: null,
      nationality: null,
      dateOfBirth: "1990-01-01",
      photoDataUrl: null,
    },
    summary: "Backend engineer. Builds payment systems. Likes small teams.",
    experience: [
      {
        company: "Acme Corp",
        role: "Senior Backend Engineer",
        startDate: "2021-01",
        endDate: null,
        description: "Owns the checkout platform.",
        achievements: ["Cut checkout latency 40%.", "Led a team of three."],
      },
    ],
    projects: [project("A"), project("B"), project("C"), project("D")],
    skills: [skill("TypeScript", "Languages", "primary")],
    education: [
      {
        institution: "UT Austin",
        degree: "B.S.",
        field: "Computer Science",
        startDate: "2013-08",
        endDate: "2017-05",
        gpa: null,
        description: null,
      },
    ],
    certifications: [
      { name: "AWS SA", issuer: "AWS", date: "2022", url: null },
    ],
    publications: null,
    languages: [{ name: "German", proficiency: "B2" }],
    volunteer: null,
    awards: null,
    hobbies: ["Chess"],
    sectionLayout: null,
    ...overrides,
  };
}

const noChanges: TailorPatch = {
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
};

function apply(
  base: ResumeJSON,
  rules?: ResumeRules,
  patch: Partial<TailorPatch> = {}
) {
  const skipped: string[] = [];
  const resume = applyTailorPatch(
    base,
    { ...noChanges, ...patch },
    skipped,
    rules
  );
  return { resume, skipped };
}

describe("applyTailorPatch with resume rules", () => {
  it("without rules (or with {}) the result is what it was before rules existed", () => {
    const base = makeResume();
    const patch = { summary: "Backend engineer. Builds payment systems." };
    const plain = apply(base, undefined, patch);
    expect(plain.skipped).toEqual([]);
    expect(plain.resume.summary).toBe(patch.summary);
    expect(apply(base, {}, patch)).toEqual(plain);
    expect(apply(base).resume).toEqual(base);
  });

  it("maxProjects keeps the first N and says so", () => {
    const { resume, skipped } = apply(makeResume(), { maxProjects: 2 });
    expect(resume.projects.map((p) => p.name)).toEqual(["A", "B"]);
    expect(skipped).toContain("/projects (kept 2 of 4: rule maxProjects)");
  });

  it("maxProjects applies after the patch, so a project the patch drops is not counted", () => {
    const { resume } = apply(
      makeResume(),
      { maxProjects: 3 },
      { drop: { ...noChanges.drop, projects: [0] } }
    );
    expect(resume.projects.map((p) => p.name)).toEqual(["B", "C", "D"]);
  });

  it("preferProjects come first and avoidProjects go first", () => {
    const rules = {
      maxProjects: 2,
      preferProjects: ["d"],
      avoidProjects: ["A"],
    };
    expect(
      apply(makeResume(), rules).resume.projects.map((p) => p.name)
    ).toEqual(["D", "B"]);
    expect(
      apply(makeResume(), { ...rules, maxProjects: 3 }).resume.projects.map(
        (p) => p.name
      )
    ).toEqual(["D", "B", "C"]);
  });

  it("maxSkills trims from the end and keeps primary skills", () => {
    const base = makeResume({
      skills: [
        skill("Go", "Languages"),
        skill("Rust", "Languages", "primary"),
        skill("SQL", "Data"),
        skill("Kafka", "Data", "primary"),
        skill("Docker", "Ops"),
      ],
    });
    const { resume, skipped } = apply(base, { maxSkills: 3 });
    expect(resume.skills.map((s) => s.name)).toEqual(["Go", "Rust", "Kafka"]);
    expect(skipped).toContain(
      "/skills (kept 3 of 5: rule maxSkills/maxSkillGroups)"
    );
  });

  it("maxSkillGroups keeps only the first N categories, primary first", () => {
    const base = makeResume({
      skills: [
        skill("Docker", "Ops"),
        skill("Go", "Languages"),
        skill("Kafka", "Data", "primary"),
        skill("SQL", "Data"),
      ],
    });
    const { resume } = apply(base, { maxSkillGroups: 2 });
    expect(resume.skills.map((s) => s.name)).toEqual([
      "Docker",
      "Kafka",
      "SQL",
    ]);
  });

  it("omitHeaderFields sets those fields to null and leaves the rest", () => {
    const { resume, skipped } = apply(makeResume(), {
      omitHeaderFields: ["phone", "dateOfBirth", "github"],
    });
    expect(resume.header.phone).toBeNull();
    expect(resume.header.dateOfBirth).toBeNull();
    expect(resume.header.location).toBe("Austin, TX");
    // github was already empty, so it is not reported.
    expect(skipped).toEqual([
      "/header (omitted phone, dateOfBirth: rule omitHeaderFields)",
    ]);
  });

  it("dropSections empties those sections", () => {
    const { resume, skipped } = apply(makeResume(), {
      dropSections: ["certifications", "hobbies", "projects"],
      maxProjects: 1,
    });
    expect(resume.certifications).toEqual([]);
    expect(resume.hobbies).toEqual([]);
    expect(resume.projects).toEqual([]);
    expect(resume.languages).toHaveLength(1);
    expect(skipped).toContain("/certifications (emptied: rule dropSections)");
    // A dropped section is not also reported as trimmed.
    expect(skipped.some((line) => line.includes("maxProjects"))).toBe(false);
  });

  describe("lockSummary", () => {
    const locked = { lockSummary: true };

    it("allows a change to the last sentence", () => {
      const summary = "Backend engineer. Builds payment systems. Wants Berlin.";
      const { resume, skipped } = apply(makeResume(), locked, { summary });
      expect(resume.summary).toBe(summary);
      expect(skipped).toEqual([]);
    });

    it("keeps the base summary and reports it when an earlier sentence changed", () => {
      const base = makeResume();
      const { resume, skipped } = apply(base, locked, {
        summary: "Senior engineer. Builds payment systems. Likes small teams.",
      });
      expect(resume.summary).toBe(base.summary);
      expect(skipped).toContain(
        "/summary (locked: only the last sentence may change)"
      );
    });

    it("keeps the base summary when the sentence count changes", () => {
      const base = makeResume();
      const { resume } = apply(base, locked, {
        summary: "Backend engineer. Builds payment systems.",
      });
      expect(resume.summary).toBe(base.summary);
    });

    it("compares plain text, ignoring tags", () => {
      const base = makeResume({
        summary: "<p>One sentence. Two sentence.</p>",
      });
      const { resume, skipped } = apply(base, locked, {
        summary: "<p>One <b>sentence</b>. Different end.</p>",
      });
      expect(resume.summary).toBe("<p>One <b>sentence</b>. Different end.</p>");
      expect(skipped).toEqual([]);
    });

    it("does not split German abbreviations, so a changed last sentence stays allowed", () => {
      const base = makeResume({
        summary: "Ich baue Systeme. Ich suche eine Rolle, z. B. im Backend.",
      });
      const summary =
        "Ich baue Systeme. Ich suche eine Rolle, u. a. im Backend.";
      const { resume, skipped } = apply(base, locked, { summary });
      expect(resume.summary).toBe(summary);
      expect(skipped).toEqual([]);
    });

    it("splitSentences keeps abbreviations and numbers inside a sentence", () => {
      expect(
        splitSentences(
          "Ich nutze Tools, z. B. Kafka, u. a. in Projekten, d. h. täglich. Umsatz stieg um 2.4M, bzw. ca. 10 % (e.g. Q3). Dr. Müller lobte das."
        )
      ).toEqual([
        "Ich nutze Tools, z. B. Kafka, u. a. in Projekten, d. h. täglich.",
        "Umsatz stieg um 2.4M, bzw. ca. 10 % (e.g. Q3).",
        "Dr. Müller lobte das.",
      ]);
    });
  });

  it("maxBulletChars reports over-long bullets and never cuts them", () => {
    const long = "x".repeat(70);
    const base = makeResume();
    base.experience[0].achievements = ["short", long];
    const { resume, skipped } = apply(base, { maxBulletChars: 60 });
    expect(resume.experience[0].achievements).toEqual(["short", long]);
    expect(skipped).toEqual([
      "/experience/0/achievements/1 (70 chars, rule is 60)",
    ]);
  });

  it("maxPages is data only here", () => {
    const base = makeResume();
    const { resume, skipped } = apply(base, { maxPages: 1 });
    expect(resume).toEqual(base);
    expect(skipped).toEqual([]);
  });
});

describe("parseResumeRules", () => {
  it("returns {} for null, bad JSON and rules out of range", () => {
    expect(parseResumeRules(null)).toEqual({});
    expect(parseResumeRules("{nope")).toEqual({});
    expect(parseResumeRules('{"maxProjects": 99}')).toEqual({});
  });

  it("returns valid rules", () => {
    expect(parseResumeRules('{"maxProjects": 2, "lockSummary": true}')).toEqual(
      {
        maxProjects: 2,
        lockSummary: true,
      }
    );
  });
});
