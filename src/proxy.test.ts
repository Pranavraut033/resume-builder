// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { config, proxy } from "./proxy";

const statusFor = (host?: string) =>
  proxy(
    new NextRequest("http://127.0.0.1:3009/settings", {
      headers: host === undefined ? {} : { host },
    })
  ).status;

const runsOn = (path: string) =>
  unstable_doesMiddlewareMatch({
    config,
    nextConfig: {},
    url: `http://127.0.0.1:3009${path}`,
  });

describe("proxy", () => {
  it("serves this computer only", () => {
    expect(statusFor("127.0.0.1:3009")).toBe(200);
    expect(statusFor("localhost:3008")).toBe(200);
    // next/image fetches /logo.png through here with no headers at all.
    expect(statusFor(undefined)).toBe(200);
    for (const host of [
      "evil.com",
      "evil.com:3009",
      "localhost.evil.com",
      "127.0.0.1.evil.com:3009",
      "",
    ]) {
      expect(statusFor(host), String(host)).toBe(403);
    }
  });

  it("skips static files, but no page path that only looks like one", () => {
    expect(runsOn("/_next/static/chunks/a.js")).toBe(false);
    expect(runsOn("/_next/image")).toBe(false);
    expect(runsOn("/favicon.ico")).toBe(false);
    for (const path of [
      "/",
      "/settings",
      "/favicon.icox",
      "/_next/staticx",
      "/_next/imagex",
    ]) {
      expect(runsOn(path), path).toBe(true);
    }
  });
});
