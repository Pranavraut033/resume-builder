/** A web address as printed on the resume: no protocol, `www.` or end slash. */
export const urlLabel = (url: string) =>
  url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");

export const withProtocol = (url: string) =>
  /^https?:\/\//i.test(url) ? url : `https://${url}`;

/**
 * Splits a label into lines of at most `max` characters, after a "/", "-",
 * "." or similar where there is one. react-pdf can't wrap a long word (it
 * overflows, or prints a "-"), so the PDF breaks long addresses itself.
 */
export function breakUrl(label: string, max: number): string[] {
  const lines: string[] = [];
  let rest = label;
  while (rest.length > max) {
    const cut = rest.slice(0, max).match(/^.*[/\-._?&=]/)?.[0].length ?? 0;
    const at = cut > max / 2 ? cut : max;
    lines.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  return [...lines, rest];
}
