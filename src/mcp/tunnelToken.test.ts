import { describe, expect, it } from "vitest";

import { hasTunnelToken } from "./tunnelToken";

describe("hasTunnelToken", () => {
  const token = "a".repeat(64);

  it("accepts the exact path, with or without a query", () => {
    expect(hasTunnelToken(`/mcp/${token}`, token)).toBe(true);
    expect(hasTunnelToken(`/mcp/${token}?x=1`, token)).toBe(true);
  });

  it("rejects anything else", () => {
    expect(hasTunnelToken("/mcp", token)).toBe(false);
    expect(hasTunnelToken(`/mcp/${token}x`, token)).toBe(false);
    expect(hasTunnelToken(`/mcp/${"b".repeat(64)}`, token)).toBe(false);
    expect(hasTunnelToken(`/x/mcp/${token}`, token)).toBe(false);
    expect(hasTunnelToken(`/mcp/${token}`, undefined)).toBe(false);
    expect(hasTunnelToken(undefined, token)).toBe(false);
  });
});
