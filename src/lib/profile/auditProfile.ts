/**
 * Deterministic profile audit: what is missing or weak in a base profile,
 * found by code alone (no AI). Every tailored resume is derived from the base
 * profile, so fixing it once fixes every resume. The AI pass
 * (`audit_profile`, templates/profile-audit.ts) covers what code cannot see
 * and is told about these findings so it does not repeat them.
 *
 * German-market items are "info", never "error": the user decides, and some
 * people leave these out on purpose.
 */
import { ResumeJSON } from "@/types/resume";

export interface ProfileAuditFinding {
  id: string;
  /** JSON Pointer of the field, e.g. `/experience/1/achievements`. */
  path: string;
  severity: "error" | "warning" | "info";
  title: string;
  detail: string;
  market?: "de";
}

/** A gap longer than this many months between entries is reported. */
const MAX_GAP_MONTHS = 3;
const MAX_BULLET_CHARS = 300;
const MIN_BULLETS = 2;
const NUMBER_CHECK_MIN_BULLETS = 3;

/**
 * Month index (year * 12 + month) from "YYYY-MM", "MM/YYYY", "MM.YYYY" or
 * "YYYY". Anything else is null: dates are never guessed, so `Date.parse` is
 * deliberately not used. A bare year is January when it starts a range and
 * December when it ends one.
 */
function parseMonth(value: string, edge: "start" | "end"): number | null {
  const text = value.trim();
  let match = /^(\d{4})-(\d{1,2})$/.exec(text);
  if (match) return monthIndex(match[1], match[2]);
  match = /^(\d{1,2})[./](\d{4})$/.exec(text);
  if (match) return monthIndex(match[2], match[1]);
  match = /^(\d{4})$/.exec(text);
  if (match) return monthIndex(match[1], edge === "start" ? "1" : "12");
  return null;
}

function monthIndex(year: string, month: string): number | null {
  const m = Number(month);
  return m >= 1 && m <= 12 ? Number(year) * 12 + (m - 1) : null;
}

function dateRange(
  startDate: string,
  endDate: string | null,
  today: Date
): { start: number; end: number } | null {
  const start = parseMonth(startDate, "start");
  if (start === null) return null;
  const todayIndex = today.getFullYear() * 12 + today.getMonth();
  // No end date (or "Present") means an ongoing entry.
  const open =
    !endDate?.trim() ||
    /^(present|heute|bis heute|current|currently|now|today|ongoing|aktuell|laufend|derzeit)$/i.test(
      endDate.trim()
    );
  const end = open ? todayIndex : parseMonth(endDate!, "end");
  return end === null ? null : { start, end };
}

const CEFR_RE = /\b(A1|A2|B1|B2|C1|C2)\b/i;
const NATIVE_RE = /\b(native|muttersprache)\b/i;

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`
    );
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".");
  } catch {
    return false;
  }
}

const normalize = (text: string) => text.trim().toLowerCase();

export function auditProfile(
  resume: ResumeJSON,
  today = new Date()
): ProfileAuditFinding[] {
  const findings: ProfileAuditFinding[] = [];
  const add = (
    check: string,
    path: string,
    severity: ProfileAuditFinding["severity"],
    title: string,
    detail: string,
    market?: "de"
  ) =>
    findings.push({
      id: `${check}:${path}`,
      path,
      severity,
      title,
      detail,
      ...(market ? { market } : {}),
    });

  const { header } = resume;

  // ── Missing basics ──────────────────────────────────────────────────────
  if (!header.name.trim()) {
    add(
      "missing-name",
      "/header/name",
      "error",
      "Name is missing",
      "Every resume starts with your name."
    );
  }
  if (!header.email.trim()) {
    add(
      "missing-email",
      "/header/email",
      "error",
      "Email is missing",
      "Employers need a way to reach you."
    );
  }
  if (!header.phone?.trim()) {
    add(
      "missing-phone",
      "/header/phone",
      "warning",
      "Phone number is missing",
      "Most employers expect a phone number."
    );
  }
  if (!header.location?.trim()) {
    add(
      "missing-location",
      "/header/location",
      "warning",
      "Location is missing",
      "Add the city you live in; readers check where you are based."
    );
  }
  if (resume.experience.length === 0) {
    add(
      "no-experience",
      "/experience",
      "error",
      "No work experience",
      "Add at least one role, internship or project-based work."
    );
  }
  if (resume.education.length === 0) {
    add(
      "no-education",
      "/education",
      "warning",
      "No education",
      "Add your degree, training or school."
    );
  }
  if (resume.skills.length === 0) {
    add(
      "no-skills",
      "/skills",
      "warning",
      "No skills",
      "List the tools and skills you want to be found for."
    );
  }
  if (!resume.summary.trim()) {
    add(
      "empty-summary",
      "/summary",
      "warning",
      "Summary is empty",
      "Two or three specific sentences about what you do and where you are strongest."
    );
  }

  // ── Experience ──────────────────────────────────────────────────────────
  const seenRoles = new Map<string, number>();
  resume.experience.forEach((exp, i) => {
    const base = `/experience/${i}`;
    const label = `${exp.role || "Role"} at ${exp.company || "company"}`;

    if (!exp.startDate.trim()) {
      add(
        "no-start-date",
        `${base}/startDate`,
        "error",
        `${label}: no start date`,
        "Every role needs a start date."
      );
    } else {
      const start = parseMonth(exp.startDate, "start");
      const end = exp.endDate ? parseMonth(exp.endDate, "end") : null;
      if (start !== null && end !== null && end < start) {
        add(
          "end-before-start",
          `${base}/endDate`,
          "error",
          `${label}: ends before it starts`,
          `Start ${exp.startDate}, end ${exp.endDate}.`
        );
      }
    }

    const bullets = exp.achievements;
    if (bullets.length < MIN_BULLETS) {
      add(
        "few-bullets",
        `${base}/achievements`,
        "warning",
        `${label}: ${bullets.length === 0 ? "no bullets" : "only one bullet"}`,
        "Aim for at least two bullets that say what you did and what came of it."
      );
    }
    bullets.forEach((bullet, j) => {
      if (bullet.length > MAX_BULLET_CHARS) {
        add(
          "long-bullet",
          `${base}/achievements/${j}`,
          "warning",
          `${label}: a bullet is ${bullet.length} characters long`,
          `Bullets over ${MAX_BULLET_CHARS} characters are hard to scan. Split it or cut it down.`
        );
      }
    });
    if (
      bullets.length >= NUMBER_CHECK_MIN_BULLETS &&
      !bullets.some((bullet) => /\d/.test(bullet))
    ) {
      add(
        "no-numbers",
        `${base}/achievements`,
        "info",
        `${label}: no figures`,
        "No bullet here has a number. Do you know a figure: users, time saved, team size?"
      );
    }

    const key = `${normalize(exp.role)}|${normalize(exp.company)}`;
    if (exp.role.trim() && exp.company.trim()) {
      if (seenRoles.has(key)) {
        add(
          "duplicate-role",
          `${base}/role`,
          "warning",
          `${label}: listed twice`,
          `Same title and company as entry ${seenRoles.get(key)! + 1}. Merge them or tell them apart.`
        );
      } else {
        seenRoles.set(key, i);
      }
    }
  });

  // ── Timeline gaps (German readers expect a gapless CV) ──────────────────
  // One start-sorted timeline, each start compared to the latest end so far,
  // so overlapping roles never produce a false gap. Unparseable dates are
  // skipped, never guessed.
  const timeline = [
    ...resume.experience.map((e, i) => ({
      path: `/experience/${i}/startDate`,
      range: dateRange(e.startDate, e.endDate, today),
    })),
    ...resume.education.map((e, i) => ({
      path: `/education/${i}/startDate`,
      range: dateRange(e.startDate, e.endDate, today),
    })),
  ]
    .flatMap(({ path, range }) => (range ? [{ path, ...range }] : []))
    .sort((a, b) => a.start - b.start);
  let latestEnd: number | null = null;
  for (const entry of timeline) {
    if (latestEnd !== null && entry.start - latestEnd > MAX_GAP_MONTHS) {
      const months = entry.start - latestEnd;
      add(
        "timeline-gap",
        entry.path,
        "warning",
        `${months}-month gap in your timeline`,
        `Nothing is listed for ${months} months before this entry. German readers expect a gapless CV, so add what you did (training, study, a project) if there is something true to say.`,
        "de"
      );
    }
    latestEnd = latestEnd === null ? entry.end : Math.max(latestEnd, entry.end);
  }

  // ── Languages ───────────────────────────────────────────────────────────
  (resume.languages ?? []).forEach((lang, i) => {
    const level = lang.proficiency.trim();
    if (!level || !(CEFR_RE.test(level) || NATIVE_RE.test(level))) {
      add(
        "language-level",
        `/languages/${i}/proficiency`,
        "warning",
        `${lang.name || "Language"}: ${level ? `"${level}" is not a standard level` : "no level"}`,
        'Use a CEFR level (A1, A2, B1, B2, C1, C2) or Native, e.g. "German — B2". Words like "fluent" are not comparable.',
        "de"
      );
    }
  });

  // ── German-market items: optional, the user decides ─────────────────────
  if (!header.photoDataUrl) {
    add(
      "no-photo",
      "/header/photoDataUrl",
      "info",
      "No photo",
      "A photo is optional but common on German CVs. Some people leave it out on purpose.",
      "de"
    );
  }
  if (!header.dateOfBirth?.trim()) {
    add(
      "no-dob",
      "/header/dateOfBirth",
      "info",
      "No date of birth",
      "Optional, and common on German CVs. Leave it out if you prefer.",
      "de"
    );
  }
  if (!header.nationality?.trim() && !header.workAuthorization?.trim()) {
    add(
      "no-work-auth",
      "/header/workAuthorization",
      "info",
      "No nationality or work authorization",
      "Optional, and common in Germany, where readers want to know if a visa is needed. Leave it out if you prefer.",
      "de"
    );
  }

  // ── Links ───────────────────────────────────────────────────────────────
  for (const field of ["linkedin", "github", "website"] as const) {
    const value = header[field]?.trim();
    if (value && !isValidUrl(value)) {
      add(
        "bad-link",
        `/header/${field}`,
        "warning",
        `${field} is not a valid link`,
        `"${value}" does not look like a web address, e.g. linkedin.com/in/your-name.`
      );
    }
  }

  return findings;
}
