import { describe, expect, it } from "vitest";

import { breakUrl, urlLabel } from "@/lib/urlLabel";

describe("urlLabel", () => {
  it("drops the protocol, www and end slash", () => {
    expect(urlLabel("https://www.github.com/a/b/")).toBe("github.com/a/b");
    expect(urlLabel("github.com/a")).toBe("github.com/a");
  });
});

describe("breakUrl", () => {
  it("leaves an address that fits alone", () => {
    expect(breakUrl("github.com/a", 20)).toEqual(["github.com/a"]);
  });

  it("breaks long addresses without losing a character", () => {
    const url = "github.com/alexandra/very-long-repository" + "x".repeat(50);
    const lines = breakUrl(url, 20);
    expect(lines.join("")).toBe(url);
    expect(lines.every((l) => l.length <= 20)).toBe(true);
    expect(lines[0]).toBe("github.com/");
  });
});
