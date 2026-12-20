import { describe, expect, it } from "vitest";

import { auditProfile } from "@/lib/profile/auditProfile";
import { ResumeJSON } from "@/types/resume";

const TODAY = new Date(2026, 0, 15);

const complete = (): ResumeJSON => ({
  header: {
    name: "Jamie Rivera",
    headline: "Backend Engineer",
    email: "jamie@example.com",
    phone: "555-0100",
    location: "Berlin",
    linkedin: "https://linkedin.com/in/jamie",
    github: "github.com/jamie",
    website: null,
    workAuthorization: "EU Blue Card",
    nationality: "German",
    dateOfBirth: "15.03.1990",
    photoDataUrl: "data:image/png;base64,AAAA",
  },
  summary: "Backend engineer building payment infrastructure.",
  experience: [
    {
      company: "Acme Corp",
      role: "Senior Engineer",
      startDate: "2017-06",
      endDate: null,
      description: "Checkout platform.",
      achievements: ["Cut latency 40%", "Led a team of 3"],
    },
  ],
  projects: [],
  skills: [{ name: "TypeScript", category: null, tier: null }],
  education: [
    {
      institution: "TU Berlin",
      degree: "B.Sc.",
      field: "CS",
      startDate: "2013-08",
      endDate: "2017-05",
      gpa: null,
      description: null,
    },
  ],
  certifications: [],
  publications: null,
  languages: [
    { name: "German", proficiency: "B2" },
    { name: "English", proficiency: "Native" },
  ],
  volunteer: null,
  awards: null,
  hobbies: null,
  sectionLayout: null,
});

const audit = (mutate: (r: ResumeJSON) => void) => {
  const r = complete();
  mutate(r);
  return auditProfile(r, TODAY);
};
const ids = (findings: { id: string }[]) =>
  findings.map((f) => f.id.split(":")[0]);

describe("auditProfile", () => {
  it("a complete profile yields no error or warning", () => {
    const findings = auditProfile(complete(), TODAY);
    expect(
      findings.filter((f) => f.severity !== "info"),
      JSON.stringify(findings)
    ).toEqual([]);
  });

  it("flags missing basics with their field path", () => {
    const findings = audit((r) => {
      r.header.name = "";
      r.header.email = "";
      r.header.phone = null;
      r.header.location = "";
      r.summary = " ";
      r.experience = [];
      r.education = [];
      r.skills = [];
    });
    const byId = Object.fromEntries(
      findings.map((f) => [f.id.split(":")[0], f])
    );
    expect(byId["missing-name"]).toMatchObject({
      path: "/header/name",
      severity: "error",
    });
    expect(byId["missing-email"].severity).toBe("error");
    expect(byId["missing-phone"].path).toBe("/header/phone");
    expect(byId["missing-location"].path).toBe("/header/location");
    expect(byId["no-experience"].severity).toBe("error");
    expect(byId["no-education"].path).toBe("/education");
    expect(byId["no-skills"].path).toBe("/skills");
    expect(byId["empty-summary"].path).toBe("/summary");
  });

  it("flags a role with no start date and one that ends before it starts", () => {
    const missing = audit((r) => {
      r.experience[0].startDate = "";
    });
    expect(missing).toContainEqual(
      expect.objectContaining({
        path: "/experience/0/startDate",
        severity: "error",
      })
    );
    const backwards = audit((r) => {
      r.experience[0].startDate = "2020-06";
      r.experience[0].endDate = "2019-01";
    });
    expect(ids(backwards)).toContain("end-before-start");
  });

  it("flags fewer than 2 bullets and a bullet over 300 characters", () => {
    const few = audit((r) => {
      r.experience[0].achievements = ["Only one 5%"];
    });
    expect(few).toContainEqual(
      expect.objectContaining({
        path: "/experience/0/achievements",
        severity: "warning",
      })
    );
    const long = audit((r) => {
      r.experience[0].achievements = ["a".repeat(301), "short 2"];
    });
    expect(long).toContainEqual(
      expect.objectContaining({ path: "/experience/0/achievements/0" })
    );
    const exactly300 = audit((r) => {
      r.experience[0].achievements = ["a".repeat(300), "short 2"];
    });
    expect(ids(exactly300)).not.toContain("long-bullet");
  });

  it("asks once per role when 3+ bullets have no number, and not when one has", () => {
    const none = audit((r) => {
      r.experience[0].achievements = [
        "Built things",
        "Ran things",
        "Shipped things",
      ];
    });
    const numberFindings = none.filter((f) => f.id.startsWith("no-numbers"));
    expect(numberFindings).toHaveLength(1);
    expect(numberFindings[0].detail).toContain("Do you know a figure");

    const one = audit((r) => {
      r.experience[0].achievements = [
        "Built things",
        "Ran 3 things",
        "Shipped things",
      ];
    });
    expect(ids(one)).not.toContain("no-numbers");
    const twoBullets = audit((r) => {
      r.experience[0].achievements = ["Built things", "Ran things"];
    });
    expect(ids(twoBullets)).not.toContain("no-numbers");
  });

  it("flags two roles with the same title and company", () => {
    const findings = audit((r) => {
      r.experience.push({
        ...r.experience[0],
        role: " senior engineer ",
        startDate: "2015-01",
        endDate: "2017-05",
      });
      r.education = [];
    });
    expect(findings).toContainEqual(
      expect.objectContaining({ id: "duplicate-role:/experience/1/role" })
    );
  });

  it("finds a 5-month gap once, with the months, and not a 2-month gap", () => {
    const gap = audit((r) => {
      r.experience[0].startDate = "2017-10"; // education ends 2017-05
    });
    const gaps = gap.filter((f) => f.id.startsWith("timeline-gap"));
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({
      severity: "warning",
      market: "de",
      path: "/experience/0/startDate",
    });
    expect(gaps[0].title).toContain("5-month");

    const small = audit((r) => {
      r.experience[0].startDate = "2017-07";
    });
    expect(ids(small)).not.toContain("timeline-gap");
  });

  it("does not report a gap for overlapping roles", () => {
    const findings = audit((r) => {
      r.experience = [
        { ...r.experience[0], startDate: "2017-06", endDate: "2024-12" },
        {
          ...r.experience[0],
          role: "Advisor",
          startDate: "2018-01",
          endDate: "2018-03",
        },
        {
          ...r.experience[0],
          role: "Lead",
          startDate: "2025-01",
          endDate: null,
        },
      ];
    });
    expect(ids(findings)).not.toContain("timeline-gap");
  });

  it("skips entries with unparseable dates instead of guessing", () => {
    const findings = audit((r) => {
      r.experience[0].startDate = "sometime in 2018";
      r.education[0].endDate = "spring";
    });
    expect(ids(findings)).not.toContain("timeline-gap");
    expect(ids(findings)).not.toContain("end-before-start");
  });

  it("accepts MM/YYYY and YYYY dates for gaps", () => {
    const findings = audit((r) => {
      r.education[0].startDate = "2013";
      r.education[0].endDate = "05/2017";
      r.experience[0].startDate = "2018";
    });
    expect(ids(findings)).toContain("timeline-gap");
  });

  it("flags 'Deutsch — fließend' and not 'German — B2'", () => {
    const bad = audit((r) => {
      r.languages = [{ name: "Deutsch", proficiency: "fließend" }];
    });
    const finding = bad.find((f) => f.id.startsWith("language-level"));
    expect(finding).toMatchObject({
      path: "/languages/0/proficiency",
      market: "de",
    });
    expect(finding?.detail).toContain("CEFR");

    const good = audit((r) => {
      r.languages = [
        { name: "German", proficiency: "German — B2" },
        { name: "German", proficiency: "B1, B2 course until 03/2026" },
        { name: "Deutsch", proficiency: "Muttersprache" },
      ];
    });
    expect(ids(good)).not.toContain("language-level");

    const empty = audit((r) => {
      r.languages = [{ name: "French", proficiency: "" }];
    });
    expect(ids(empty)).toContain("language-level");
  });

  it("reports the German-market items as optional info, never error or warning", () => {
    const findings = audit((r) => {
      r.header.photoDataUrl = null;
      r.header.dateOfBirth = null;
      r.header.nationality = null;
      r.header.workAuthorization = null;
    });
    const de = findings.filter((f) => f.market === "de");
    expect(de.map((f) => f.id.split(":")[0]).sort()).toEqual([
      "no-dob",
      "no-photo",
      "no-work-auth",
    ]);
    for (const f of de) {
      expect(f.severity).toBe("info");
      expect(f.detail.toLowerCase()).toContain("optional");
    }
  });

  it("flags a link that is not a valid URL and accepts scheme-less ones", () => {
    const findings = audit((r) => {
      r.header.linkedin = "not a url";
      r.header.github = "github";
      r.header.website = "example.com/me";
    });
    expect(
      findings.filter((f) => f.id.startsWith("bad-link")).map((f) => f.path)
    ).toEqual(["/header/linkedin", "/header/github"]);
  });
});
