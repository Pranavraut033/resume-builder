/**
 * What a new user hands over in the first-run steps (the resume text) and how far the assistant has got with it. Pure: shared by the
 * screen, the server action and the MCP server.
 */
import { z } from "zod";

export const SetupMaterialSchema = z.object({
  /** ISO time the setup began; older assistant calls don't count. */
  startedAt: z.string(),
  resume: z
    .object({
      name: z.string().max(300),
      text: z.string().trim().min(50).max(100_000),
    })
    .nullable(),
  /** For the greeting only; the profile's name comes from the assistant. */
  firstName: z.string().nullable(),
  /** Set when the first real job exists; the text above is deleted then. */
  finishedJobId: z.number().nullable(),
});
export type SetupMaterial = z.infer<typeof SetupMaterialSchema>;

export const SETUP_MESSAGE =
  "This is my first run of Udaan. Set up my profile from my resume, then make my resume for one job. Keep it quick.";
/** For agents that can install things themselves. */
export const INSTALL_MESSAGE =
  "Install Udaan from https://github.com/Pranavraut033/udaan-plugin. Read the README and follow the steps for your app: as a plugin, or as a local MCP server. If there is a step only I can do, tell me exactly what to click or type.";
export const AUDIT_MESSAGE =
  "Audit my profile in Udaan and go through the findings with me one at a time.";

// ── What the assistant has done so far ───────────────────────────────────

export const SETUP_STAGES = [
  { id: "reached", label: "Found Udaan" },
  { id: "profile", label: "Reading your resume" },
  { id: "job", label: "Reading the job you pick" },
  { id: "resume", label: "Writing your resume for it" },
] as const;

/**
 * How many stages are done, from the logged call names (`submit:<purpose>`,
 * with ` failed` appended when the server refused it). A later stage implies
 * the earlier ones. No calls means the assistant hasn't started, even if the
 * user made a profile by hand: they still need to see the message to send.
 */
export function doneStages(input: {
  calls: string[];
  hasProfile: boolean;
}): number {
  if (input.calls.length === 0) return 0;
  if (input.calls.includes("submit:parse_job")) return 3;
  return input.hasProfile ? 2 : 1;
}

// ── First name ───────────────────────────────────────────────────────────

const NAME_WORD = /^\p{Lu}[\p{L}'’-]*\.?$/u;
const NOT_A_NAME =
  /\b(resume|résumé|curriculum|vitae|cv|lebenslauf|profile?|summary|contact|kontakt|engineer|developer|entwickler(in)?|manager|designer|analyst|consultant|berater(in)?|director|specialist|teacher|nurse|student|senior|junior|lead|street|road)\b|stra(ß|ss)e/iu;
const TITLE = /^(dr|prof|mr|mrs|ms|mx|herr|frau|dipl|ing|med)\.?$/i;

/**
 * The first name, if one of the first lines is clearly a name. Only used to
 * say hello, so anything doubtful is null: no greeting beats a wrong one.
 */
export function findFirstName(text: string): string | null {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 5);
  for (const line of lines) {
    const words = line.split(/\s+/).filter((word) => !TITLE.test(word));
    if (
      words.length < 2 ||
      words.length > 4 ||
      NOT_A_NAME.test(line) ||
      !words.every((w, i) =>
        i > 0 && i < words.length - 1
          ? NAME_WORD.test(w) ||
            /^(van|von|de|der|den|da|di|la|zu|bin|al)$/.test(w)
          : NAME_WORD.test(w)
      )
    )
      continue;
    const first = words[0];
    if (first.replace(".", "").length < 2) return null;
    return first === first.toUpperCase()
      ? first
          .toLowerCase()
          .replace(/(^|[-'’])\p{L}/gu, (hit) => hit.toUpperCase())
      : first;
  }
  return null;
}

// ── Contact details in the raw resume text ───────────────────────────────

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// "+49 30 5550142", "0176/1234567", "(030) 555 01 42", "555-123-4567",
// "5551234567", "98765 43210".
const PHONE =
  /(?:\+|\(0|(?<![\w\-/.])0)\d[\d \-()/.]{5,}\d|(?<![\w\-/.])\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b|(?<![\w\-/.])\d{5} \d{5}\b/g;
const DATE_LIKE = /\b(?:0?[1-9]|1[0-2])[./-](?:19|20)\d{2}\b/;

/** PDFs use special spaces and dashes inside numbers; one for one, plain ones. */
function plain(text: string): string {
  return text
    .replace(/[\u00a0\u2007\u2009\u202f]/g, " ")
    .replace(/[\u2010-\u2013]/g, "-");
}

function phones(text: string): string[] {
  return (text.match(PHONE) ?? []).filter(
    (hit) => !DATE_LIKE.test(hit) && hit.replace(/\D/g, "").length >= 7
  );
}

/** The person's own email and phone: the first of each in the text. */
export function findContact(text: string): {
  email: string | null;
  phone: string | null;
} {
  return {
    email: text.match(EMAIL)?.[0] ?? null,
    phone: phones(plain(text))[0]?.trim() ?? null,
  };
}

// shortcut: emails and phone numbers only. Addresses and birth dates have no
// reliable pattern, so the first-run screen says they stay in; revisit if the
// app ever parses resumes locally.
export function maskContact(
  text: string,
  placeholders: { email: string; phone: string }
): string {
  let out = plain(text).replace(EMAIL, placeholders.email);
  for (const phone of phones(out)) {
    out = out.split(phone).join(placeholders.phone);
  }
  return out;
}
