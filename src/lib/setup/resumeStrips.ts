/**
 * A resume as a few short strips, for the page beside the first-run steps.
 * Display only: nothing here is stored or sent anywhere.
 */
import { findContact } from "./setupMaterial";

import type { ResumeJSON } from "@/types/resume";

export interface Strip {
  /** The same line keeps its strip when the page changes. */
  id: string;
  title: string;
  detail?: string;
}

export const MAX_STRIPS = 7;

const HEADING =
  /^(work |professional |berufs)?(experience|erfahrung|employment|education|ausbildung|bildung|skills|kenntnisse|fähigkeiten|languages|sprachen|projects|projekte|summary|profile?|contact|kontakt|interests|hobbies|references|lebenslauf|curriculum vitae|resume|résumé|cv):?$/i;

const clean = (text: string) =>
  text
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function toStrips(lines: { title: string; detail?: string }[]): Strip[] {
  const seen = new Set<string>();
  return lines
    .map(({ title, detail }) => ({
      title: clean(title),
      detail: detail ? clean(detail) : undefined,
    }))
    .filter(({ title, detail }) => {
      const id = `${title}|${detail ?? ""}`;
      if (!title || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, MAX_STRIPS)
    .map((line) => ({ ...line, id: `${line.title}|${line.detail ?? ""}` }));
}

/** The first telling lines of raw resume text: no name, headings or contact. */
export function stripsFromText(
  text: string,
  firstName: string | null
): Strip[] {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/^[\s#*•·–-]+/, "").trim())
    .filter(Boolean);
  return toStrips(
    lines
      .filter((line, i) => {
        const contact = findContact(line);
        const isName =
          i < 5 &&
          firstName !== null &&
          line.split(/\s+/).length <= 4 &&
          line.toLowerCase().includes(firstName.toLowerCase());
        return (
          line.length >= 12 &&
          !isName &&
          !HEADING.test(line) &&
          !contact.email &&
          !contact.phone
        );
      })
      .map((title) => ({ title }))
  );
}

/** The finished resume, in its own order. */
export function stripsFromResume(resume: ResumeJSON): Strip[] {
  const { experience, projects, skills, languages, education } = resume;
  return toStrips([
    ...experience.slice(0, 3).map((job) => ({
      title: [job.role, job.company].filter(Boolean).join(", "),
      detail: job.achievements[0] ?? job.description ?? undefined,
    })),
    ...projects.slice(0, 2).map((project) => ({
      title: project.name ?? "",
      detail: project.description ?? undefined,
    })),
    ...(skills.length > 0
      ? [
          {
            title: "Skills",
            detail: skills
              .slice(0, 6)
              .map((skill) => skill.name)
              .join(", "),
          },
        ]
      : []),
    ...education.slice(0, 1).map((school) => ({
      title: [school.degree, school.field].filter(Boolean).join(" "),
      detail: school.institution ?? undefined,
    })),
    ...(languages?.length
      ? [
          {
            title: "Languages",
            detail: languages.map((language) => language.name).join(", "),
          },
        ]
      : []),
  ]);
}

// ── The example on the first screen ──────────────────────────────────────

/** Facts of the sample person (SAMPLE_BASE_PROFILE), shortened. */
const EXAMPLE = {
  shops: {
    title: "Websites in PHP and WordPress",
    detail: "For local shops and clubs",
  },
  clients: {
    title: "Talked to clients directly",
    detail: "Wrote the tickets, estimated the work",
  },
  club: {
    title: "Cash book for a sports club",
    detail: "Built with PHP and MySQL",
  },
  mentor: {
    title: "Mentored two junior developers",
    detail: "Ran the weekly frontend guild",
  },
  tests: {
    title: "Wrote the Playwright test suite",
    detail: "No more manual regression day",
  },
  map: {
    title: "Map planning tool in React",
    detail: "For a bike-courier cooperative",
  },
  next: {
    title: "Moved the booking site to Next.js",
    detail: "Page load from 3.1 s to 1.4 s",
  },
};
const pick = (...ids: (keyof typeof EXAMPLE)[]): Strip[] =>
  ids.map((id) => ({ id: `example-${id}`, ...EXAMPLE[id] }));

export const EXAMPLE_ALL = pick(
  "shops",
  "clients",
  "club",
  "mentor",
  "tests",
  "map",
  "next"
);
export type ExampleJob = "frontend" | "lead";
export const EXAMPLE_JOBS: Record<
  ExampleJob,
  { title: string; note: string; strips: Strip[] }
> = {
  frontend: {
    title: "Frontend developer",
    note: "Logistics software, Berlin",
    strips: pick("next", "map", "tests", "mentor"),
  },
  lead: {
    title: "Team lead, web",
    note: "Agency for local clients",
    strips: pick("mentor", "clients", "next", "shops"),
  },
};
