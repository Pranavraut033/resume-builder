const CEFR_LEVELS: Record<string, number> = {
  a1: 1,
  a2: 2,
  b1: 3,
  b2: 3,
  c1: 4,
  c2: 5,
};

/** Ordered: longer/more specific phrases first so "upper intermediate" beats "intermediate". */
const WORD_LEVELS: [string, number][] = [
  ["mother tongue", 5],
  ["native", 5],
  ["bilingual", 5],
  ["fluent", 5],
  ["proficient", 5],
  ["advanced", 4],
  ["upper intermediate", 3],
  ["upper-intermediate", 3],
  ["intermediate", 3],
  ["conversational", 3],
  ["elementary", 2],
  ["basic", 2],
  ["beginner", 1],
];

/**
 * Short level for the text language style: drops a trailing parenthetical
 * ("C1 (Full Professional)" -> "C1"). A level that is only a parenthetical
 * ("(Fluent)") keeps its text without the parens.
 */
export function languageLevelLabel(
  proficiency: string | null | undefined
): string {
  const text = (proficiency ?? "").trim();
  const stripped = text.replace(/\s*\([^()]*\)$/, "").trim();
  if (stripped) return stripped;
  return text.replace(/^\(\s*([^()]*?)\s*\)$/, "$1");
}

/**
 * Maps a free-text proficiency ("C1", "Native", "Upper intermediate") to a
 * 1-5 level for the dots language style, or null when it can't be read.
 */
export function parseLanguageLevel(proficiency: string): number | null {
  const text = proficiency.toLowerCase();
  const cefr = text.match(/\b[abc][12]\b/);
  if (cefr) return CEFR_LEVELS[cefr[0]];
  for (const [word, level] of WORD_LEVELS) {
    if (text.includes(word)) return level;
  }
  return null;
}
