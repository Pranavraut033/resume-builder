/**
 * A first profile from raw resume text, without any AI: for people who go on
 * without an assistant. It sorts lines under the headings it knows and never
 * drops one, so there is something to edit instead of an empty page.
 *
 * shortcut: jobs are not split into company, role and dates, they arrive as
 * one list of lines; parse them only if many people really take this way.
 */
import { findContact, findFirstName } from "./setupMaterial";

import type { ResumeJSON } from "@/types/resume";

type Part =
  | "top"
  | "contact"
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "languages"
  | "projects"
  | "hobbies";

const HEADINGS: [Part, RegExp][] = [
  [
    "contact",
    /^(contact|contact details|personal details|kontakt|persönliche daten)$/i,
  ],
  [
    "summary",
    /^(summary|professional summary|profile?|about( me)?|über mich|kurzprofil)$/i,
  ],
  [
    "experience",
    /^((work|professional) )?experience$|^employment( history)?$|^(berufs)?erfahrung$|^beruflicher werdegang$/i,
  ],
  ["education", /^education$|^(aus)?bildung$|^studium$/i],
  ["skills", /^((technical|key) )?skills$|^kenntnisse$|^fähigkeiten$/i],
  ["languages", /^languages$|^sprach(en|kenntnisse)$/i],
  ["projects", /^((personal|side) )?projects$|^projekte$/i],
  [
    "hobbies",
    /^(hobbies|interests|hobbies (and|&) interests|interessen|hobbys)$/i,
  ],
];
const TITLE_LINE = /^(resume|résumé|cv|curriculum vitae|lebenslauf)$/i;
const LINK = /(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}\/[^\s|•·,]+/gi;

export function profileFromText(text: string): Partial<ResumeJSON> {
  const parts: Record<Part, string[]> = {
    top: [],
    contact: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    languages: [],
    projects: [],
    hobbies: [],
  };
  let part: Part = "top";
  for (const raw of text.split("\n")) {
    const line = raw.replace(/^[\s#*•·–-]+/, "").trim();
    if (!line) continue;
    const label = line.replace(/\s*:$/, "");
    const heading = HEADINGS.find(([, pattern]) => pattern.test(label));
    if (heading) part = heading[0];
    else if (!TITLE_LINE.test(label)) parts[part].push(line);
  }

  const firstName = findFirstName(text)?.toLowerCase();
  const nameAt = firstName
    ? parts.top.findIndex((line) => line.toLowerCase().includes(firstName))
    : -1;
  const name = nameAt < 0 ? "" : parts.top.splice(nameAt, 1)[0];

  const { email, phone } = findContact(text);
  let linkedin: string | null = null;
  let github: string | null = null;
  // Takes the contact details out of a line; returns what else it says.
  const rest = (line: string) => {
    let left = line.replace(LINK, (link) => {
      if (!linkedin && /linkedin\.com/i.test(link)) linkedin = link;
      else if (!github && /github\.com/i.test(link)) github = link;
      else return link;
      return "|";
    });
    for (const known of [email, phone])
      if (known) left = left.replace(known, "|");
    return left
      .replace(
        /\b(e-?mail|phone|mobile|tel(efon)?|linkedin|github)\b\s*[.:]?\s*(?=\||$)/gi,
        ""
      )
      .split(/[|•·]/)
      .map((bit) => bit.trim())
      .filter(Boolean);
  };
  const about: string[] = [];
  const location: string[] = parts.contact.flatMap(rest);
  for (const line of parts.top) {
    const bits = rest(line);
    if (bits.join() === line) about.push(line);
    else location.push(...bits);
  }
  const headline =
    about[0] && about[0].length <= 80 ? (about.shift() ?? null) : null;

  return {
    header: {
      name,
      headline,
      email: email ?? "",
      phone,
      location: location.join(", ") || null,
      linkedin,
      github,
      website: null,
      workAuthorization: null,
      nationality: null,
      dateOfBirth: null,
      photoDataUrl: null,
    },
    summary: [...about, ...parts.summary].join(" "),
    experience: parts.experience.length
      ? [
          {
            company: "",
            role: "",
            startDate: "",
            endDate: null,
            description: "",
            achievements: parts.experience,
          },
        ]
      : [],
    projects: parts.projects.map((line) => ({
      name: line,
      description: "",
      technologies: [],
      url: null,
      startDate: null,
      endDate: null,
    })),
    education: parts.education.map((line) => ({
      institution: line,
      degree: "",
      field: "",
      startDate: "",
      endDate: null,
      gpa: null,
      description: null,
    })),
    skills: list(parts.skills).map((skill) => ({
      name: skill,
      category: null,
      tier: null,
    })),
    languages: list(parts.languages).map((language) => ({
      name: language,
      proficiency: "",
    })),
    hobbies: list(parts.hobbies),
  };
}

const list = (lines: string[]) =>
  lines
    .flatMap((line) => line.split(/[,;|•·]/))
    .map((item) => item.trim())
    .filter(Boolean);
