import { timingSafeEqual } from "node:crypto";

/** True only when `url`'s path is exactly `/mcp/<token>` (query ignored). */
export function hasTunnelToken(
  url: string | undefined,
  token: string | undefined
): boolean {
  if (!token || !url) return false;
  const got = Buffer.from(url.split("?")[0]);
  const expected = Buffer.from(`/mcp/${token}`);
  return got.length === expected.length && timingSafeEqual(got, expected);
}
