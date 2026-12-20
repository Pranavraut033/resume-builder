/**
 * Cover-letter checks that never block a save: the caller shows the findings.
 * Separate from lint.ts because those findings are auto-applied resume fixes.
 */
import { AI_TELL_VERBS } from "@/lib/llm/prompts/lexicon";

export interface CoverLetterFinding {
  rule: string;
  message: string;
  excerpt?: string;
}

const MIN_WORDS = 180;
const MAX_WORDS = 400;
const MAX_PARAGRAPHS = 5;
const WEAK_OPENER = /^\s*(i am writing to|hiermit bewerbe ich mich)/i;

export function lintCoverLetter(text: string): CoverLetterFinding[] {
  const findings: CoverLetterFinding[] = [];
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < MIN_WORDS || words > MAX_WORDS)
    findings.push({
      rule: "word-count",
      message: `${words} words; a cover letter reads best at ${MIN_WORDS}-${MAX_WORDS}.`,
    });

  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  if (paragraphs > MAX_PARAGRAPHS)
    findings.push({
      rule: "paragraphs",
      message: `${paragraphs} paragraphs; keep it to ${MAX_PARAGRAPHS} at most.`,
    });

  const opener = text.match(WEAK_OPENER)?.[1];
  if (opener)
    findings.push({
      rule: "opener",
      message: "Opens with a stock phrase; start with the fit or the company.",
      excerpt: opener,
    });

  for (const word of AI_TELL_VERBS.split(", ")) {
    const hit = text.match(new RegExp(`\\b${word}\\b`, "i"))?.[0];
    if (hit)
      findings.push({
        rule: "banned-word",
        message: `"${hit}" reads as machine-written; use plainer wording.`,
        excerpt: hit,
      });
  }

  return findings;
}
