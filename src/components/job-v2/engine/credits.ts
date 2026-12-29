/** Longest `title — venue` string (in characters) that still fits a half-width credits row. */
const CREDITS_TWO_UP_MAX_CHARS = 40;
/** Fewest items for which two columns are worth it. */
const CREDITS_TWO_UP_MIN_ITEMS = 4;

/**
 * Whether a credits-style list flows in 2 columns: at least 4 items and every
 * `title — venue` line short enough for half the width. Shared by the DOM and
 * PDF engines so both make the same call.
 */
export function creditsTwoUp(
  items: { title?: string; venue?: string; link?: string }[]
): boolean {
  if (items.length < CREDITS_TWO_UP_MIN_ITEMS) return false;
  return items.every(
    (it) =>
      `${it.title ?? ""}${it.link ? ` ${it.link}` : ""} — ${it.venue ?? ""}`
        .length <= CREDITS_TWO_UP_MAX_CHARS
  );
}
