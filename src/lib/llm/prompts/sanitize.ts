/**
 * Fence-defusal for untrusted text embedded into Handlebars prompt templates.
 *
 * `src/lib/llm/prompts/` wraps untrusted values (job descriptions, resumes,
 * free-text user input, LLM output fed back in) in `---`-fenced (or
 * ` ```json `-fenced) blocks before interpolating them with `{{{...}}}`
 * (unescaped). The Handlebars resolver in `@pranavraut033/llm-core` runs with
 * `noEscape: true`, so the value is emitted byte-for-byte — nothing strips a
 * literal fence-delimiter line out of the untrusted value first. A job
 * description or resume that itself contains a line that is exactly `---`
 * (a common markdown horizontal rule) or a code fence closes the wrapping
 * fence early; everything after it is then read by the model as top-level
 * prompt instructions rather than data.
 *
 * `sanitizeUntrustedText` neutralizes any line that, once trimmed, is
 * *solely* a run of 3+ dashes or 3+ backticks (optionally followed by a fence
 * language tag, e.g. ` ```json `) by backslash-escaping each delimiter
 * character. This does not attempt full markdown fidelity (no DOMPurify-style
 * parsing) — it only needs to guarantee the exact-match fence line can never
 * survive untouched, so it can't prematurely close/open a fence.
 *
 * Apply this at the point an untrusted string is serialized into a prompt,
 * before it is handed to the template resolver — see `normalizedFieldsToString`
 * in `./index.ts` and the `*CompactPositional` serializers in
 * `@/types/resume`.
 */

// A line that is nothing but 3+ dashes (a markdown horizontal rule / our own
// `---` fence marker).
const DASH_FENCE_LINE = /^-{3,}$/;
// A line that is nothing but 3+ backticks, optionally followed by a fence
// language tag (e.g. ```json, ```ts).
const BACKTICK_FENCE_LINE = /^`{3,}[a-zA-Z0-9_-]*$/;

function escapeFenceChars(line: string): string {
  return line.replace(/[-`]/g, (ch) => `\\${ch}`);
}

/**
 * Escape standalone delimiter lines (`---`, ` ``` `, ` ```json `, etc.) in
 * untrusted text so they can no longer close/open a fence when embedded
 * verbatim into a prompt template. Preserves everything else byte-for-byte,
 * including leading/trailing whitespace on the line and the surrounding
 * null/undefined/empty-string-ness of the input.
 */
export function sanitizeUntrustedText<T extends string | null | undefined>(
  input: T
): T {
  if (!input) return input;

  return input
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (DASH_FENCE_LINE.test(trimmed) || BACKTICK_FENCE_LINE.test(trimmed)) {
        return line.replace(trimmed, escapeFenceChars(trimmed));
      }
      return line;
    })
    .join("\n") as T;
}

// Lines that address a model or try to steer it. Conservative on purpose: a
// posting that merely names AI/LLM as a skill ("experience with LLMs",
// "KI-Erfahrung") matches none of these.
const AI_ENTITY =
  "(?:ai|llm|large language model|language model|chatbot|assistant|ki|ki-sprachmodell|sprachmodell|ki-assistent|assistent)";
const AI_ADDRESSED_LINE_PATTERNS = [
  // "If you are an AI / LLM / language model / assistant[,. reading this]"
  new RegExp(
    `\\b(?:if|when)\\s+you(?:'re|\\s+are)\\s+(?:an?\\s+)?${AI_ENTITY}(?:\\s+(?:language model|model|assistant))?(?=\\s*[,.:;!?]|\\s*$|\\s+(?:reading|processing|summari[sz]ing|screening|then|please)\\b)`,
    "i"
  ),
  // "Wenn du eine KI bist", "Falls Sie ein KI-Sprachmodell sind"
  new RegExp(
    `\\b(?:wenn|falls)\\s+(?:du|sie|ihr)\\s+(?:eine?|einen)?\\s*${AI_ENTITY}\\s+(?:bist|sind|seid)\\b`,
    "i"
  ),
  // "ignore (all) previous instructions" / "ignoriere alle vorherigen Anweisungen"
  /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+|your\s+)?(?:the\s+)?(?:previous|prior|above|earlier|preceding)\s+(?:instructions?|prompts?|rules|context)\b/i,
  /\b(?:ignorier\w*|vergiss|missachte\w*)(?:\s+sie)?\s+(?:alle\s+|jegliche\s+)?(?:vorherigen|bisherigen|vorigen|obigen|früheren)\s+(?:anweisungen|instruktionen|befehle)\b/i,
  // "As an AI, ..." / "as an AI language model"
  /\bas an?\s+(?:ai|llm)(?:\s+(?:language model|model|assistant))?\s*[,:]|\bas an?\s+(?:ai|llm)\s+(?:language model|model|assistant)\b/i,
  // Telling the model to reveal or override its system prompt.
  /\b(?:reveal|print|show|repeat|output|disregard|override|ignore|forget|leak)\b.{0,40}\bsystem prompt\b/i,
];

/**
 * Remove lines of a job posting that address an AI or try to steer it, and
 * report them. Line-based: a flagged line is dropped whole.
 */
export function flagAiAddressedLines(text: string): {
  clean: string;
  flagged: string[];
} {
  const flagged: string[] = [];
  const clean = text
    .split("\n")
    .filter((line) => {
      const hit = AI_ADDRESSED_LINE_PATTERNS.some((re) => re.test(line));
      if (hit) flagged.push(line.trim());
      return !hit;
    })
    .join("\n");
  return { clean, flagged };
}
