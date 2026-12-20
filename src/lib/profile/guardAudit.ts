/**
 * Checks on the AI half of the profile audit, shared by the MCP `submit` guard
 * (src/mcp/guards.ts) and the in-app panel, so an "Apply" button and an
 * assistant both only ever see suggestions that passed them.
 *
 * The rule: a suggestion may only reword what the profile already says. Any
 * number or capitalised proper noun in it that appears nowhere in the profile
 * is a new fact, so the suggestion is dropped and the finding becomes a
 * question for the candidate.
 */
import { getValueByPointer } from "fast-json-patch";

import { MergedProfileFinding, ProfileAuditJSON } from "@/types/profileAudit";
import { ResumeJSON } from "@/types/resume";

import { auditProfile, ProfileAuditFinding } from "./auditProfile";

/** One line per finding, for the `audit_profile` prompt's "already found" block. */
export function findingsToPromptLines(findings: ProfileAuditFinding[]): string {
  return findings.map((f) => `- ${f.path}: ${f.title}`).join("\n");
}

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, v]) => {
      // The photo is base64, not text a person wrote.
      if (key !== "photoDataUrl") collectStrings(v, out);
    });
  }
  return out;
}

const NUMBER_RE = /\d+(?:[.,]\d+)*/g;
// A word, "Node.js", "C++", "C#", "Müller-Schmidt". Unicode-aware so German
// umlauts and ß stay inside a word.
const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}+#'’-]*(?:\.[\p{L}\p{N}]+)*/gu;
const SENTENCE_START_RE = /(^|[.!?:;•\n–—-])\s*$/u;

const normalizeNumber = (n: string) => n.replace(/,/g, ".");

/**
 * The numbers and capitalised words in `suggestion` that the profile does not
 * contain. Empty means the suggestion adds no new fact.
 *
 * ponytail: heuristic, safe direction. A capitalised word is "new" if it is
 * absent from the profile and not the first word of a sentence, so German
 * common nouns (always capitalised) and inflections ("Teams" for "Team") can
 * cost a valid reword its suggestion, never let an invented employer through.
 * Spelled-out numbers ("three") are not detected. Upgrade path: a stemmer, if
 * valid rewordings get dropped too often.
 */
export function introducedFacts(
  suggestion: string,
  resume: ResumeJSON
): string[] {
  const known = collectStrings(resume).join("\n");
  const knownNumbers = new Set(
    (known.match(NUMBER_RE) ?? []).map(normalizeNumber)
  );
  const knownWords = new Set(
    (known.match(WORD_RE) ?? []).map((w) => w.toLowerCase())
  );

  const added = new Set<string>();
  for (const n of suggestion.match(NUMBER_RE) ?? []) {
    if (!knownNumbers.has(normalizeNumber(n))) added.add(n);
  }
  for (const match of suggestion.matchAll(WORD_RE)) {
    const word = match[0];
    if (!/^\p{Lu}/u.test(word)) continue;
    if (SENTENCE_START_RE.test(suggestion.slice(0, match.index))) continue;
    if (!knownWords.has(word.toLowerCase())) added.add(word);
  }
  return [...added];
}

function resolves(resume: ResumeJSON, path: string): boolean {
  try {
    return getValueByPointer(resume, path) !== undefined;
  } catch {
    return false;
  }
}

/**
 * The model's findings, checked against the profile: unresolved paths are
 * dropped, a suggestion that adds a fact is turned into a question. `skipped`
 * says what was changed so the caller can tell the user.
 */
export function guardAiFindings(
  resume: ResumeJSON,
  submitted: ProfileAuditJSON
): { findings: MergedProfileFinding[]; skipped: string[] } {
  const skipped: string[] = [];
  const findings: MergedProfileFinding[] = [];

  for (const f of submitted.findings) {
    if (!resolves(resume, f.path)) {
      skipped.push(`${f.path}: dropped, no such field in the profile`);
      continue;
    }
    let question = f.question?.trim() || undefined;
    let suggestion = f.suggestion?.trim() || undefined;
    if (suggestion) {
      const added = introducedFacts(suggestion, resume);
      if (added.length > 0) {
        skipped.push(
          `${f.path}: suggestion dropped, it adds ${added.map((a) => `"${a}"`).join(", ")} which the profile does not contain`
        );
        suggestion = undefined;
        question ??=
          "A rewording needed details your profile does not have. What is accurate here?";
      }
    }
    findings.push({
      path: f.path,
      severity: f.severity,
      title: f.title,
      detail: f.detail,
      source: "ai",
      ...(question ? { question } : {}),
      ...(suggestion ? { suggestion } : {}),
    });
  }
  return { findings, skipped };
}

/** Deterministic findings first, then the model's, guarded. */
export function mergeProfileAudit(
  resume: ResumeJSON,
  submitted: ProfileAuditJSON,
  today = new Date()
): { findings: MergedProfileFinding[]; skipped: string[] } {
  const code: MergedProfileFinding[] = auditProfile(resume, today).map(
    ({ id: _id, ...f }) => ({ ...f, source: "code" as const })
  );
  const ai = guardAiFindings(resume, submitted);
  return { findings: [...code, ...ai.findings], skipped: ai.skipped };
}
