// Next-free helpers for job URLs on applicant-tracking systems (ATS). Those
// boards are JavaScript apps: fetching the page returns an empty shell, so for
// known systems we read the posting from the same public JSON/XML endpoints the
// jobsearch plugin's adapters use. Pure functions + an injectable fetch, so the
// server action and the MCP process can both use them.

export type AtsSystem =
  | "ashby"
  | "greenhouse"
  | "lever"
  | "recruitee"
  | "smartrecruiters"
  | "personio"
  | "workable";

export interface AtsMatch {
  system: AtsSystem;
  company: string;
  jobId: string;
  /** Page hostname; picks the Personio host (.de/.com) and Lever's EU region. */
  host?: string;
}

export interface AtsPosting {
  title: string;
  company: string;
  location: string;
  /** Plain text. */
  description: string;
  url: string;
}

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * HTML to plain text, keeping line breaks where the page had blocks. Used for
 * both the generic page path and ATS descriptions.
 */
export function htmlToText(html: string): string {
  return (
    html
      // Remove script tags and their content
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
      // Remove style tags and their content
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
      // Remove HTML comments
      .replace(/<!--[\s\S]*?-->/g, "")
      // Drop nav/header/footer/aside/form chrome (site nav, cookie banners,
      // related-jobs rails, sign-in prompts) - not part of the job
      // description itself.
      .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, "")
      .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, "")
      .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, "")
      .replace(/<aside\b[^<]*(?:(?!<\/aside>)<[^<]*)*<\/aside>/gi, "")
      .replace(/<form\b[^<]*(?:(?!<\/form>)<[^<]*)*<\/form>/gi, "")
      // Keep line breaks where the page had blocks: this text is stored and
      // shown as the job description, not just parsed.
      .replace(/\s+/g, " ")
      .replace(
        /<(?:br|\/?(?:p|div|li|ul|ol|h[1-6]|section|article|tr|table))\b[^>]*>/gi,
        "\n"
      )
      // Remove all HTML tags
      .replace(/<[^>]+>/g, " ")
      // Decode common HTML entities
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      // Collapse spaces and blank lines
      .replace(/[^\S\n]+/g, " ")
      .replace(/ ?\n[ \n]*/g, "\n")
      // Trim
      .trim()
  );
}

const SHELL_PHRASE =
  /(?:enable|activate|turn on) javascript|javascript (?:is|must be) (?:required|disabled|needed|not enabled)|javascript is not enabled|requires javascript to|javascript (?:aktivieren|einschalten|erforderlich|ist deaktiviert)|(?:aktivieren|aktiviere) sie javascript/i;

/**
 * True for the empty page a JavaScript app serves without JavaScript. The
 * length gate matters: a real posting for a developer role mentions
 * JavaScript all the time.
 */
export function looksLikeJsShell(text: string): boolean {
  const visible = text.replace(/\s+/g, " ").trim();
  return visible.length < 400 && SHELL_PHRASE.test(visible);
}

const segment = (s: string | undefined): string | null => {
  if (!s) return null;
  try {
    return decodeURIComponent(s) || null;
  } catch {
    return s;
  }
};

/** Which ATS posting a URL points at, or null when it is not a known one. */
export function detectAts(url: string): AtsMatch | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const [p0, p1, p2] = u.pathname.split("/").filter(Boolean).map(segment);

  if (host === "jobs.ashbyhq.com" && p0 && p1) {
    return { system: "ashby", company: p0, jobId: p1 };
  }
  const isGreenhouseHost =
    host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io";
  if (isGreenhouseHost && p0 && p1 === "jobs" && p2) {
    return { system: "greenhouse", company: p0, jobId: p2 };
  }
  // gh_jid on a company domain: only usable when the URL itself names the board.
  const ghJid = u.searchParams.get("gh_jid");
  const ghBoard = isGreenhouseHost ? p0 : u.searchParams.get("for");
  if (ghJid && ghBoard) {
    return { system: "greenhouse", company: ghBoard, jobId: ghJid };
  }
  if ((host === "jobs.lever.co" || host === "jobs.eu.lever.co") && p0 && p1) {
    return { system: "lever", company: p0, jobId: p1, host };
  }
  if (host.endsWith(".recruitee.com") && p0 === "o" && p1) {
    const company = host.slice(0, -".recruitee.com".length);
    if (company && !company.includes(".") && company !== "www") {
      return { system: "recruitee", company, jobId: p1 };
    }
  }
  if (host === "jobs.smartrecruiters.com" && p0 && p1) {
    // Public URLs are /<company>/<id>-<slug>; the API wants the numeric id.
    return {
      system: "smartrecruiters",
      company: p0,
      jobId: p1.match(/^\d+/)?.[0] ?? p1,
    };
  }
  const personio = host.match(/^([a-z0-9-]+)\.jobs\.personio\.(?:de|com)$/);
  if (personio && p0 === "job" && p1) {
    return { system: "personio", company: personio[1], jobId: p1, host };
  }
  if (host === "apply.workable.com" && p0 && p1 === "j" && p2) {
    return { system: "workable", company: p0, jobId: p2 };
  }
  return null;
}

const HEADERS = {
  "User-Agent": "udaan-job-import/1.0",
};

async function get(
  fetchImpl: FetchImpl,
  url: string,
  accept: string
): Promise<Response> {
  const res = await fetchImpl(url, {
    method: "GET",
    headers: { ...HEADERS, Accept: accept },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${new URL(url).host}`);
  return res;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- third-party JSON, read defensively */
type Json = any;

const str = (x: unknown): string => (typeof x === "string" ? x : "");

// Personio's feed is XML with CDATA; same tiny reader as the jobsearch adapter.
const unxml = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
const tag = (block: string, name: string): string | null => {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? unxml(m[1]) : null;
};

const notFound = () => new Error("Posting not found on the board.");
const enc = encodeURIComponent;

/** Reads one posting from the system's public endpoint. Throws when it cannot. */
export async function fetchAtsPosting(
  match: AtsMatch,
  fetchImpl: FetchImpl = fetch
): Promise<AtsPosting> {
  const { system, company, jobId } = match;

  if (system === "ashby") {
    const body: Json = await (
      await get(
        fetchImpl,
        `https://api.ashbyhq.com/posting-api/job-board/${enc(company)}`,
        "application/json"
      )
    ).json();
    const j = (body.jobs ?? []).find((x: Json) => x.id === jobId);
    if (!j) throw notFound();
    return {
      title: str(j.title),
      company,
      location: str(j.location),
      description:
        str(j.descriptionPlain) || htmlToText(str(j.descriptionHtml)),
      url: str(j.jobUrl),
    };
  }

  if (system === "greenhouse") {
    const body: Json = await (
      await get(
        fetchImpl,
        `https://boards-api.greenhouse.io/v1/boards/${enc(company)}/jobs?content=true`,
        "application/json"
      )
    ).json();
    const j = (body.jobs ?? []).find((x: Json) => String(x.id) === jobId);
    if (!j) throw notFound();
    return {
      title: str(j.title),
      company: str(j.company_name) || company,
      location: str(j.location?.name),
      // Greenhouse escapes its HTML (&lt;p&gt;): unescape the tags first.
      description: htmlToText(
        str(j.content).replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      ),
      url: str(j.absolute_url),
    };
  }

  if (system === "lever") {
    const api = match.host?.includes(".eu.")
      ? "api.eu.lever.co"
      : "api.lever.co";
    const body: Json = await (
      await get(
        fetchImpl,
        `https://${api}/v0/postings/${enc(company)}?mode=json`,
        "application/json"
      )
    ).json();
    const j = (Array.isArray(body) ? body : []).find(
      (x: Json) => x.id === jobId
    );
    if (!j) throw notFound();
    return {
      title: str(j.text),
      company,
      location: str(j.categories?.location),
      description: [
        str(j.descriptionPlain),
        ...(j.lists ?? []).map(
          (l: Json) => `${str(l.text)}\n${htmlToText(str(l.content))}`
        ),
        str(j.additionalPlain),
      ]
        .filter(Boolean)
        .join("\n"),
      url: str(j.hostedUrl),
    };
  }

  if (system === "recruitee") {
    const body: Json = await (
      await get(
        fetchImpl,
        `https://${enc(company)}.recruitee.com/api/offers/`,
        "application/json"
      )
    ).json();
    // The numeric `id` is not in the page URL; the slug is the last path part of careers_url.
    const j = (body.offers ?? []).find(
      (x: Json) =>
        x.status === "published" &&
        (x.slug === jobId || str(x.careers_url).split("/").pop() === jobId)
    );
    if (!j) throw notFound();
    return {
      title: str(j.title),
      company: str(j.company_name) || company,
      location: str(j.location) || str(j.city),
      description: htmlToText(
        `${str(j.description)}<br>${str(j.requirements)}`
      ),
      url: str(j.careers_url),
    };
  }

  if (system === "workable") {
    const body: Json = await (
      await get(
        fetchImpl,
        `https://apply.workable.com/api/v1/widget/accounts/${enc(company)}?details=true`,
        "application/json"
      )
    ).json();
    const j = (body.jobs ?? []).find((x: Json) => x.shortcode === jobId);
    if (!j) throw notFound();
    return {
      title: str(j.title),
      company: str(body.name) || company,
      location: [j.city, j.country].filter(Boolean).join(", "),
      description: htmlToText(str(j.description)),
      url: str(j.url) || str(j.shortlink),
    };
  }

  if (system === "smartrecruiters") {
    const j: Json = await (
      await get(
        fetchImpl,
        `https://api.smartrecruiters.com/v1/companies/${enc(company)}/postings/${enc(jobId)}`,
        "application/json"
      )
    ).json();
    const sections = Object.values(j.jobAd?.sections ?? {}) as Json[];
    return {
      title: str(j.name),
      company: str(j.company?.name) || company,
      location: str(j.location?.fullLocation),
      description: sections
        .map((s) => `${str(s.title)}\n${htmlToText(str(s.text))}`)
        .join("\n"),
      url: `https://jobs.smartrecruiters.com/${company}/${jobId}`,
    };
  }

  // personio
  const host = match.host ?? `${company}.jobs.personio.de`;
  const xml = await (
    await get(fetchImpl, `https://${host}/xml`, "application/xml")
  ).text();
  const block = [...xml.matchAll(/<position>([\s\S]*?)<\/position>/g)].find(
    ([, p]) => tag(p, "id") === jobId
  )?.[1];
  if (!block) throw notFound();
  return {
    title: tag(block, "name") ?? "",
    company,
    location: tag(block, "office") ?? "",
    description: [
      ...block.matchAll(/<jobDescription>([\s\S]*?)<\/jobDescription>/g),
    ]
      .map(
        ([, d]) =>
          `${tag(d, "name") ?? ""}\n${htmlToText(tag(d, "value") ?? "")}`
      )
      .join("\n"),
    url: `https://${host}/job/${jobId}`,
  };
}
