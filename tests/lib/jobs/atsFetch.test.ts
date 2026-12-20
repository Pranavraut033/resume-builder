import { describe, expect, it, vi } from "vitest";

import {
  detectAts,
  fetchAtsPosting,
  looksLikeJsShell,
  type FetchImpl,
} from "@/lib/jobs/atsFetch";

const reply = (body: unknown, ok = true): FetchImpl =>
  vi.fn(async () => ({
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  })) as unknown as FetchImpl;

describe("detectAts", () => {
  it.each([
    [
      "https://jobs.ashbyhq.com/acme/6f1c-uuid",
      { system: "ashby", company: "acme", jobId: "6f1c-uuid" },
    ],
    [
      "https://boards.greenhouse.io/acme/jobs/4012345",
      { system: "greenhouse", company: "acme", jobId: "4012345" },
    ],
    [
      "https://job-boards.greenhouse.io/acme/jobs/4012345?gh_src=x",
      { system: "greenhouse", company: "acme", jobId: "4012345" },
    ],
    [
      "https://boards.greenhouse.io/acme?gh_jid=77",
      { system: "greenhouse", company: "acme", jobId: "77" },
    ],
    [
      "https://careers.example.com/job?gh_jid=77&for=acme",
      { system: "greenhouse", company: "acme", jobId: "77" },
    ],
    [
      "https://jobs.lever.co/acme/0a1b-2c3d/apply",
      { system: "lever", company: "acme", jobId: "0a1b-2c3d" },
    ],
    [
      "https://acme.recruitee.com/o/senior-engineer",
      { system: "recruitee", company: "acme", jobId: "senior-engineer" },
    ],
    [
      "https://jobs.smartrecruiters.com/Acme/743999-senior-engineer",
      { system: "smartrecruiters", company: "Acme", jobId: "743999" },
    ],
    [
      "https://jobs.smartrecruiters.com/Acme/743999",
      { system: "smartrecruiters", company: "Acme", jobId: "743999" },
    ],
    [
      "https://acme.jobs.personio.de/job/1234567?language=de",
      { system: "personio", company: "acme", jobId: "1234567" },
    ],
    [
      "https://acme.jobs.personio.com/job/42",
      { system: "personio", company: "acme", jobId: "42" },
    ],
    [
      "https://apply.workable.com/acme/j/ABC123DEF4/",
      { system: "workable", company: "acme", jobId: "ABC123DEF4" },
    ],
  ])("%s", (url, expected) => {
    expect(detectAts(url)).toMatchObject(expected);
  });

  it.each([
    "https://example.com/careers/42",
    "https://careers.example.com/job?gh_jid=77",
    "https://evil.com/jobs.ashbyhq.com/acme/1",
    "https://jobs.ashbyhq.com.evil.com/acme/1",
    "https://jobs.ashbyhq.com/acme",
    "not a url",
  ])("is null for %s", (url) => {
    expect(detectAts(url)).toBeNull();
  });
});

describe("fetchAtsPosting", () => {
  it("ashby: picks the posting by id from the board", async () => {
    const f = reply({
      jobs: [
        { id: "other", title: "Nope", descriptionPlain: "x" },
        {
          id: "j1",
          title: "Backend Engineer",
          location: "Berlin",
          jobUrl: "https://jobs.ashbyhq.com/acme/j1",
          descriptionPlain: "Plain text body",
        },
      ],
    });
    const p = await fetchAtsPosting(
      { system: "ashby", company: "acme", jobId: "j1" },
      f
    );
    expect(p).toMatchObject({
      title: "Backend Engineer",
      location: "Berlin",
      description: "Plain text body",
    });
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/acme"
    );
  });

  it("ashby: converts HTML when there is no plain text", async () => {
    const p = await fetchAtsPosting(
      { system: "ashby", company: "acme", jobId: "j1" },
      reply({
        jobs: [
          { id: "j1", title: "T", descriptionHtml: "<p>One</p><p>Two</p>" },
        ],
      })
    );
    expect(p.description).toBe("One\nTwo");
  });

  it("greenhouse: unescapes the double-escaped content", async () => {
    const f = reply({
      jobs: [
        {
          id: 4012345,
          title: "Data Engineer",
          company_name: "Acme GmbH",
          location: { name: "Berlin" },
          absolute_url: "https://boards.greenhouse.io/acme/jobs/4012345",
          content:
            "&lt;p&gt;Build pipelines&lt;/p&gt;&lt;ul&gt;&lt;li&gt;SQL&lt;/li&gt;&lt;/ul&gt;",
        },
      ],
    });
    const p = await fetchAtsPosting(
      { system: "greenhouse", company: "acme", jobId: "4012345" },
      f
    );
    expect(p).toMatchObject({
      title: "Data Engineer",
      company: "Acme GmbH",
      location: "Berlin",
      description: "Build pipelines\nSQL",
    });
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(
      "https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true"
    );
  });

  it("lever: joins plain text, lists and the closing block; EU host for EU boards", async () => {
    const f = reply([
      {
        id: "L1",
        text: "SRE",
        categories: { location: "Berlin" },
        hostedUrl: "https://jobs.eu.lever.co/acme/L1",
        descriptionPlain: "Keep it running.",
        lists: [{ text: "You bring", content: "<li>Linux</li><li>Go</li>" }],
        additionalPlain: "We are fair.",
      },
    ]);
    const p = await fetchAtsPosting(
      {
        system: "lever",
        company: "acme",
        jobId: "L1",
        host: "jobs.eu.lever.co",
      },
      f
    );
    expect(p.title).toBe("SRE");
    expect(p.description).toBe(
      "Keep it running.\nYou bring\nLinux\nGo\nWe are fair."
    );
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(
      "https://api.eu.lever.co/v0/postings/acme?mode=json"
    );
  });

  it("recruitee: matches the offer by the slug in careers_url", async () => {
    const p = await fetchAtsPosting(
      { system: "recruitee", company: "acme", jobId: "senior-engineer" },
      reply({
        offers: [
          {
            id: 1,
            status: "published",
            title: "Other",
            careers_url: "https://acme.recruitee.com/o/other",
          },
          {
            id: 2,
            status: "published",
            title: "Senior Engineer",
            location: "Munich",
            careers_url: "https://acme.recruitee.com/o/senior-engineer",
            description: "<p>Lead the team</p>",
            requirements: "<p>10 years</p>",
          },
        ],
      })
    );
    expect(p).toMatchObject({
      title: "Senior Engineer",
      location: "Munich",
      description: "Lead the team\n10 years",
    });
  });

  it("workable: matches the shortcode", async () => {
    const p = await fetchAtsPosting(
      { system: "workable", company: "acme", jobId: "ABC123" },
      reply({
        name: "Acme",
        jobs: [
          { shortcode: "ZZZ", title: "Nope", description: "<p>no</p>" },
          {
            shortcode: "ABC123",
            title: "Designer",
            city: "Hamburg",
            country: "Germany",
            url: "https://apply.workable.com/acme/j/ABC123/",
            description: "<p>Design things</p>",
          },
        ],
      })
    );
    expect(p).toMatchObject({
      title: "Designer",
      company: "Acme",
      location: "Hamburg, Germany",
      description: "Design things",
    });
  });

  it("smartrecruiters: reads the posting and joins its sections", async () => {
    const f = reply({
      name: "Product Manager",
      company: { name: "Acme" },
      location: { fullLocation: "Berlin, DE" },
      jobAd: {
        sections: {
          jobDescription: {
            title: "Job Description",
            text: "<p>Own the roadmap</p>",
          },
          qualifications: {
            title: "Qualifications",
            text: "<ul><li>MBA</li></ul>",
          },
        },
      },
    });
    const p = await fetchAtsPosting(
      { system: "smartrecruiters", company: "Acme", jobId: "743999" },
      f
    );
    expect(p).toMatchObject({
      title: "Product Manager",
      company: "Acme",
      location: "Berlin, DE",
    });
    expect(p.description).toBe(
      "Job Description\nOwn the roadmap\nQualifications\nMBA"
    );
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(
      "https://api.smartrecruiters.com/v1/companies/Acme/postings/743999"
    );
  });

  it("personio: finds the position in the XML feed on the page's host", async () => {
    const xml = `<?xml version="1.0"?><workzag-jobs>
      <position><id>1</id><name>Other</name><office>Köln</office></position>
      <position><id>42</id><name>Account Manager</name><office>Berlin</office>
        <jobDescriptions>
          <jobDescription><name>Your tasks</name><value><![CDATA[<p>Sell &amp; grow</p>]]></value></jobDescription>
          <jobDescription><name>Profile</name><value><![CDATA[<ul><li>German C1</li></ul>]]></value></jobDescription>
        </jobDescriptions>
      </position></workzag-jobs>`;
    const f = reply(xml);
    const p = await fetchAtsPosting(
      {
        system: "personio",
        company: "acme",
        jobId: "42",
        host: "acme.jobs.personio.com",
      },
      f
    );
    expect(p).toMatchObject({ title: "Account Manager", location: "Berlin" });
    expect(p.description).toBe("Your tasks\nSell & grow\nProfile\nGerman C1");
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(
      "https://acme.jobs.personio.com/xml"
    );
  });

  it("throws when the posting is not on the board", async () => {
    await expect(
      fetchAtsPosting(
        { system: "ashby", company: "acme", jobId: "gone" },
        reply({ jobs: [{ id: "j1", title: "T" }] })
      )
    ).rejects.toThrow(/not found/i);
  });

  it("throws on an HTTP error", async () => {
    await expect(
      fetchAtsPosting(
        { system: "lever", company: "acme", jobId: "x" },
        reply({}, false)
      )
    ).rejects.toThrow(/HTTP 500/);
  });

  it("encodes the company slug into the API path", async () => {
    const f = reply({ jobs: [] });
    await fetchAtsPosting(
      { system: "ashby", company: "a/b?c", jobId: "x" },
      f
    ).catch(() => undefined);
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(
      "https://api.ashbyhq.com/posting-api/job-board/a%2Fb%3Fc"
    );
  });
});

describe("looksLikeJsShell", () => {
  it.each([
    "You need to enable JavaScript to run this app.",
    "JavaScript is required to view this page.",
    "Bitte JavaScript aktivieren, um diese Seite zu nutzen.",
    "Jobs at Acme\nPlease enable JavaScript in your browser.",
  ])("true for a shell: %s", (text) => {
    expect(looksLikeJsShell(text)).toBe(true);
  });

  it("is false for a 2,000-character posting that mentions JavaScript", () => {
    const text = (
      "We build web apps in JavaScript and TypeScript. You enable JavaScript tooling for the team. " +
      "JavaScript is required for this role, so JavaScript depth matters. Experience with JavaScript frameworks. "
    )
      .repeat(12)
      .slice(0, 2000);
    expect(text.length).toBe(2000);
    expect(text.match(/JavaScript/g)!.length).toBeGreaterThanOrEqual(5);
    expect(looksLikeJsShell(text)).toBe(false);
  });

  it("is false for a short page with no such phrase", () => {
    expect(looksLikeJsShell("Senior Engineer. Apply now.")).toBe(false);
  });
});
