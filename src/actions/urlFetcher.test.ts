import dns from "node:dns";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchJobDescriptionFromUrl } from "./urlFetcher";

vi.mock("node:dns", () => ({
  default: {
    promises: {
      lookup: vi.fn(),
    },
  },
}));

const mockedLookup = dns.promises.lookup as unknown as ReturnType<typeof vi.fn>;

describe("fetchJobDescriptionFromUrl", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("rejects a request to a resolved loopback IP without calling fetch", async () => {
    mockedLookup.mockResolvedValue([{ address: "127.0.0.1", family: 4 }]);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "http://localhost.example.com/job"
    );

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/disallowed|internal/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects a request to a resolved RFC1918 private IP without calling fetch", async () => {
    mockedLookup.mockResolvedValue([{ address: "10.0.0.5", family: 4 }]);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "http://internal.example.com/job"
    );

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/disallowed|internal/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects a request to the cloud metadata link-local address", async () => {
    mockedLookup.mockResolvedValue([{ address: "169.254.169.254", family: 4 }]);
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "http://metadata.example.com/latest/meta-data"
    );

    expect(result.success).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects when a public host redirects to a private IP", async () => {
    // First lookup: the initial public host resolves to a public IP.
    // Second lookup: the redirect target resolves to a private IP.
    mockedLookup
      .mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }])
      .mockResolvedValueOnce([{ address: "10.0.0.5", family: 4 }]);

    const fetchSpy = vi.fn().mockResolvedValueOnce({
      status: 302,
      ok: false,
      headers: new Headers({ location: "http://internal.example.com/secret" }),
    });
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "http://public.example.com/job"
    );

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/disallowed|internal/i);
    // Only the initial hop should have hit fetch; the redirect target must
    // be blocked before a second fetch is issued.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("allows a normal public host through and returns extracted content", async () => {
    mockedLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);

    const html =
      "<html><head><style>body{color:red}</style></head><body><script>evil()</script>" +
      "<h1>Senior Software Engineer</h1><p>We are looking for a skilled engineer to join our team " +
      "and build great products for our customers around the world.</p></body></html>";

    const fetchSpy = vi.fn().mockResolvedValueOnce({
      status: 200,
      ok: true,
      headers: new Headers({ "content-type": "text/html; charset=utf-8" }),
      text: async () => html,
    });
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "http://public.example.com/job"
    );

    expect(result.success).toBe(true);
    expect(result.content).toContain("Senior Software Engineer");
    expect(result.content).not.toContain("evil()");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("keeps the page's line structure, since the text is stored as the job description", async () => {
    mockedLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    // Over the fetcher's minimum content length, like the test above.
    const duties = "Own the payments platform from design to production. "
      .repeat(3)
      .trim();
    global.fetch = vi.fn().mockResolvedValueOnce({
      status: 200,
      ok: true,
      headers: new Headers({ "content-type": "text/html" }),
      text: async () =>
        `<html><body><h1>Backend  Engineer</h1><p>${duties}</p><ul><li>Kafka</li><li>Go</li></ul></body></html>`,
    }) as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl("https://example.com/job");

    expect(result.success).toBe(true);
    expect(
      result.content
        ?.split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
    ).toEqual(["Backend Engineer", duties, "Kafka", "Go"]);
  });

  it("fails with a paste hint instead of returning a JavaScript shell as the job", async () => {
    mockedLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    global.fetch = vi.fn().mockResolvedValueOnce({
      status: 200,
      ok: true,
      headers: new Headers({ "content-type": "text/html" }),
      text: async () =>
        '<html><head><title>Jobs</title></head><body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div></body></html>',
    }) as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl("https://example.com/job");

    expect(result).toEqual({
      success: false,
      error:
        "This page needs JavaScript to show the job. Paste the job text instead.",
    });
  });

  it("reads a known applicant-system posting from its API, not the JavaScript page", async () => {
    mockedLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({
        jobs: [
          {
            id: "j1",
            title: "Backend Engineer",
            location: "Berlin",
            descriptionPlain:
              "Own the payments platform from design to production, together with a small team.",
          },
        ],
      }),
    });
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "https://jobs.ashbyhq.com/acme/j1"
    );

    expect(result.success).toBe(true);
    expect(result.content).toContain("Backend Engineer");
    expect(result.content).toContain("Own the payments platform");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][0]).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/acme"
    );
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("falls back to the page fetch when the applicant-system API fails", async () => {
    mockedLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({ status: 500, ok: false })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        headers: new Headers({ "content-type": "text/html" }),
        text: async () =>
          "<html><body><noscript>Please enable JavaScript to view this page.</noscript></body></html>",
      });
    global.fetch = fetchSpy as unknown as typeof fetch;

    const result = await fetchJobDescriptionFromUrl(
      "https://jobs.ashbyhq.com/acme/j1"
    );

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy.mock.calls[1][0]).toBe("https://jobs.ashbyhq.com/acme/j1");
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/needs JavaScript/);
  });
});
