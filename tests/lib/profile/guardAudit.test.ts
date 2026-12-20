import { describe, expect, it } from "vitest";

import {
  guardAiFindings,
  introducedFacts,
  mergeProfileAudit,
} from "@/lib/profile/guardAudit";
import { ProfileAuditJSON } from "@/types/profileAudit";
import { ResumeJSON } from "@/types/resume";

const base = (): ResumeJSON => ({
  header: {
    name: "Jamie Rivera",
    headline: "Backend Engineer",
    email: "jamie@example.com",
    phone: "555-0100",
    location: "Berlin",
    linkedin: null,
    github: null,
    website: null,
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl: "data:image/png;base64,QUJDMTIz",
  },
  summary: "Backend engineer for payment systems.",
  experience: [
    {
      company: "Acme Corp",
      role: "Senior Engineer",
      startDate: "2017-06",
      endDate: null,
      description: "Billing.",
      achievements: [
        "Responsible for the billing service",
        "Cut checkout latency 40% using Kafka retries",
      ],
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

const german = (): ResumeJSON => {
  const r = base();
  r.summary = "Backend-Entwicklerin für Zahlungssysteme.";
  r.experience[0] = {
    company: "Müller GmbH",
    role: "Entwicklerin",
    startDate: "2017-06",
    endDate: null,
    description: "Abrechnung.",
    achievements: [
      "Verantwortlich für die Abrechnungsplattform",
      "Entwicklung der Abrechnungsplattform mit 3 Entwicklern",
    ],
  };
  return r;
};

describe("introducedFacts (English)", () => {
  it("lets a plain reword through", () => {
    expect(
      introducedFacts("Built and ran the billing service", base())
    ).toEqual([]);
    expect(
      introducedFacts(
        "Reduced checkout latency by 40% with Kafka retries",
        base()
      )
    ).toEqual([]);
  });

  it("catches a new number", () => {
    expect(
      introducedFacts("Cut checkout latency 55% using Kafka retries", base())
    ).toEqual(["55"]);
    expect(
      introducedFacts("Ran the billing service for 2 years", base())
    ).toEqual(["2"]);
  });

  it("catches a new employer or tool name, but not a sentence-initial word", () => {
    expect(
      introducedFacts("Ran the billing service at Stripe", base())
    ).toEqual(["Stripe"]);
    expect(
      introducedFacts("Migrated the billing service to Kubernetes", base())
    ).toEqual(["Kubernetes"]);
    expect(
      introducedFacts("Managed billing. Owned the retries.", base())
    ).toEqual([]);
  });

  it("does not count the photo's base64 as profile text", () => {
    expect(introducedFacts("Ran 123 billing runs", base())).toEqual(["123"]);
  });
});

describe("introducedFacts (German)", () => {
  it("lets a reword with umlauts and known names through", () => {
    expect(
      introducedFacts(
        "Aufbau der Abrechnungsplattform mit 3 Entwicklern bei Müller GmbH",
        german()
      )
    ).toEqual([]);
  });

  it("catches a new number or company", () => {
    expect(
      introducedFacts(
        "Aufbau der Abrechnungsplattform mit 5 Entwicklern",
        german()
      )
    ).toEqual(["5"]);
    expect(
      introducedFacts("Aufbau der Abrechnungsplattform für Siemens", german())
    ).toEqual(["Siemens"]);
    expect(
      introducedFacts(
        "Aufbau der Abrechnungsplattform bei Müller und Süßmann",
        german()
      )
    ).toEqual(["Süßmann"]);
  });

  it("treats German decimals and English decimals as the same number", () => {
    const r = german();
    r.summary = "Senkung der Kosten um 2,5 Prozent.";
    expect(introducedFacts("Kosten um 2.5 Prozent gesenkt", r)).toEqual([]);
  });
});

const finding = (over: Partial<ProfileAuditJSON["findings"][number]>) => ({
  path: "/experience/0/achievements/0",
  severity: "warning" as const,
  title: "Vague",
  detail: "Says nothing checkable.",
  question: null,
  suggestion: null,
  ...over,
});

describe("guardAiFindings", () => {
  it("keeps a clean suggestion and a plain question as they are", () => {
    const { findings, skipped } = guardAiFindings(base(), {
      findings: [
        finding({ suggestion: "Ran the billing service" }),
        finding({ path: "/summary", question: "What are you best at?" }),
      ],
    });
    expect(skipped).toEqual([]);
    expect(findings[0]).toMatchObject({
      suggestion: "Ran the billing service",
      source: "ai",
    });
    expect(findings[0]).not.toHaveProperty("question");
    expect(findings[1]).toMatchObject({ question: "What are you best at?" });
    expect(findings[1]).not.toHaveProperty("suggestion");
  });

  it("drops a finding whose path does not resolve, and says so", () => {
    const { findings, skipped } = guardAiFindings(base(), {
      findings: [
        finding({ path: "/experience/7/achievements/0", question: "Q?" }),
        finding({ path: "/nope", question: "Q?" }),
        finding({ path: "/header/phone", question: "Still there?" }),
      ],
    });
    expect(findings.map((f) => f.path)).toEqual(["/header/phone"]);
    expect(skipped).toHaveLength(2);
  });

  it("turns a suggestion that adds a number into a question-only finding", () => {
    const { findings, skipped } = guardAiFindings(base(), {
      findings: [
        finding({ suggestion: "Ran the billing service for 12 clients" }),
        finding({
          suggestion: "Ran the billing service at Stripe",
          question: "Which clients did it serve?",
        }),
      ],
    });
    expect(findings).toHaveLength(2);
    expect(findings[0]).not.toHaveProperty("suggestion");
    expect(findings[0].question).toBeTruthy();
    expect(findings[1]).not.toHaveProperty("suggestion");
    expect(findings[1].question).toBe("Which clients did it serve?");
    expect(skipped[0]).toContain('"12"');
    expect(skipped[1]).toContain('"Stripe"');
  });

  it("applies the same rule to a German profile", () => {
    const { findings, skipped } = guardAiFindings(german(), {
      findings: [
        finding({
          suggestion: "Aufbau der Abrechnungsplattform mit 3 Entwicklern",
        }),
        finding({ suggestion: "Aufbau der Abrechnungsplattform für Siemens" }),
      ],
    });
    expect(findings[0].suggestion).toBeTruthy();
    expect(findings[1]).not.toHaveProperty("suggestion");
    expect(skipped).toHaveLength(1);
  });
});

describe("mergeProfileAudit", () => {
  it("puts the deterministic findings in front of the model's", () => {
    const r = base();
    r.header.phone = null;
    const { findings } = mergeProfileAudit(r, {
      findings: [finding({ question: "Q?" })],
    });
    const firstAi = findings.findIndex((f) => f.source === "ai");
    expect(firstAi).toBeGreaterThan(0);
    expect(findings.slice(0, firstAi).every((f) => f.source === "code")).toBe(
      true
    );
    expect(findings.slice(firstAi).every((f) => f.source === "ai")).toBe(true);
    expect(findings.find((f) => f.path === "/header/phone")).toMatchObject({
      source: "code",
      severity: "warning",
    });
  });
});
