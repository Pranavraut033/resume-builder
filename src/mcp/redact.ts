/**
 * Contact-detail redaction at the MCP boundary. The assistant runs at a
 * vendor, so by default these header fields leave the device only as fixed
 * placeholders; writes that carry a placeholder get the stored value back
 * instead of overwriting it. Pure: no Prisma, no I/O.
 *
 * Name, headline and the public links stay: a cover letter needs the name.
 */
import type { ResumeJSON } from "@/types/resume";

export const REDACTED_FIELDS = [
  "email",
  "phone",
  "location",
  "dateOfBirth",
  "nationality",
  "workAuthorization",
  "photoDataUrl",
] as const;

type RedactedField = (typeof REDACTED_FIELDS)[number];

export const PLACEHOLDERS: Record<RedactedField, string> = {
  email: "[email hidden]",
  phone: "[phone hidden]",
  location: "[address hidden]",
  dateOfBirth: "[date of birth hidden]",
  nationality: "[nationality hidden]",
  workAuthorization: "[work permit hidden]",
  photoDataUrl: "[photo hidden]",
};

const PLACEHOLDER_VALUES: string[] = Object.values(PLACEHOLDERS);

interface WithHeader {
  header: ResumeJSON["header"];
}

/** Copy with the seven header fields replaced; null or empty stays as it is. */
export function redactResume<T extends WithHeader>(resume: T): T {
  const header: Record<string, unknown> = { ...resume.header };
  for (const field of REDACTED_FIELDS) {
    if (header[field]) header[field] = PLACEHOLDERS[field];
  }
  return { ...resume, header } as T;
}

/**
 * Copy where every placeholder the assistant sent back is replaced by the
 * stored value. A real new value is kept as given. With nothing stored a
 * placeholder becomes null (email, a required string, becomes "").
 */
export function restoreResume<T extends WithHeader>(
  incoming: T,
  stored: WithHeader | null | undefined
): T {
  if (!incoming?.header) return incoming;
  const header: Record<string, unknown> = { ...incoming.header };
  const storedHeader = stored?.header as Record<string, unknown> | undefined;
  for (const field of REDACTED_FIELDS) {
    const value = header[field];
    if (typeof value !== "string") continue;
    const real = storedHeader?.[field];
    if (PLACEHOLDER_VALUES.includes(value)) {
      header[field] = real ?? (field === "email" ? "" : null);
    } else if (PLACEHOLDER_VALUES.some((p) => value.includes(p))) {
      // "Berlin, [address hidden]": a placeholder inside other text must not
      // be saved either. Put the stored value (or nothing) in its place.
      header[field] = PLACEHOLDER_VALUES.reduce(
        (text, p) => text.split(p).join(typeof real === "string" ? real : ""),
        value
      ).trim();
    }
  }
  return { ...incoming, header } as T;
}

const PHONE_SEPARATORS = /[\s\-().]/g;
const MIN_LITERAL_LEN = 4; // shorter values would hit unrelated text

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The phone with or without spaces, dashes and brackets between its characters. */
function phonePattern(phone: string): RegExp | null {
  const compact = phone.replace(PHONE_SEPARATORS, "");
  if (compact.replace(/\D/g, "").length < MIN_LITERAL_LEN) return null;
  return new RegExp([...compact].map(escapeRegExp).join("[\\s\\-().]*"), "g");
}

/** Replaces the stored email, phone and location wherever they appear in free text. */
export function redactText(text: string, resume: WithHeader): string {
  const { email, phone, location, dateOfBirth } = resume.header;
  let out = text;
  if (email && email.length >= MIN_LITERAL_LEN) {
    out = out.split(email).join(PLACEHOLDERS.email);
  }
  if (dateOfBirth && dateOfBirth.length >= MIN_LITERAL_LEN) {
    out = out.split(dateOfBirth).join(PLACEHOLDERS.dateOfBirth);
  }
  const phoneRe = phone ? phonePattern(phone) : null;
  if (phoneRe) out = out.replace(phoneRe, PLACEHOLDERS.phone);
  // ponytail: a bare city ("Berlin") is left alone in free text, or every job
  // in that city would lose its location. Only an address-like value (it has a
  // comma or a digit) is scrubbed. The header field itself is always hidden.
  if (
    location &&
    location.length >= MIN_LITERAL_LEN &&
    /[,\d]/.test(location)
  ) {
    out = out.split(location).join(PLACEHOLDERS.location);
  }
  return out;
}

/** The reverse of `redactText`, for text the assistant wrote (a cover letter). */
export function restoreText(text: string, stored: WithHeader): string {
  const { email, phone, location } = stored.header;
  let out = text;
  if (email) out = out.split(PLACEHOLDERS.email).join(email);
  if (phone) out = out.split(PLACEHOLDERS.phone).join(phone);
  if (location) out = out.split(PLACEHOLDERS.location).join(location);
  return out;
}
