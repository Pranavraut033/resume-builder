/**
 * Shared word-lists interpolated into more than one prompt template. Kept
 * here instead of inlined per-template so the membership can't drift between
 * copies (the tailoring and cover-letter lists once differed).
 */

// Stock verbs recruiters read as an AI tell. Comma-joined for interpolation
// into a sentence ("Avoid spearheaded, leveraged, ...").
export const AI_TELL_VERBS =
  "spearheaded, leveraged, orchestrated, utilized, championed";
