# MCP server

This app can expose its resume-building flows — job parsing, tailoring, Deep Analysis,
Fit Check, cover letter generation, editing, proofreading — as
[Model Context Protocol](https://modelcontextprotocol.io) tools, so you can
drive them from Claude Desktop (or any other MCP-capable host). The server hands out this app's own prompts and validates/
persists whatever structured result the connected model sends back; the
_reasoning_ runs on your existing Claude/chat subscription, not a
provider API key configured in this app. That means no API key is needed for
this path, you can use a better model than you'd otherwise pay for per token,
and the app's prompt engineering and anti-hallucination guards stay
authoritative instead of being reimplemented in a chat window.

The server is purely additive — it never calls an LLM itself and never
touches API keys. It only reads/writes this app's local SQLite database and
returns prompts for whatever's connected to reason over. The app's own AI
buttons are unaffected by whether this is enabled.

See `skills/resume-mcp/SKILL.md` for the step-by-step runbook a connected
model should follow once it's talking to this server, and
[`MCP_ARCHITECTURE.md`](./MCP_ARCHITECTURE.md) for how the server itself is
built (module map, request lifecycle, the `add_job` draft state machine,
guard/validation flow) — this doc covers setup and security, not internals.

The server exposes 26 tools: `get_setup`, `search_jobs`, `list_flows`, `get_prompt`, `submit`,
`apply_resume_ops`, `align_resume_terms`, `list_profiles`, `list_jobs`,
`fetch_url`, `get_job`, `get_job_state` (old name for `get_job`, same result),
`get_profile`, `preview_profile_edit`, `apply_profile_edit`, `create_profile`,
`get_cover_letter`, `set_cover_letter`, `export_pdf`, `list_versions`,
`restore_version`, `update_job`, `get_customization`, `set_customization`,
`get_resume_rules`, `set_resume_rules`.

| Tool                                      | What it does                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_jobs`                               | Newest first, 25 by default plus `total`. Filters: `query`, `profileId`, `status`, `includeBookmarks` (bookmarks, i.e. `BOOKMARKED` jobs, are left out unless `true` or `status` is `BOOKMARKED`). Rows: `id`, `company`, `role`, `status`, `url`, `updatedAt`, `hidden`, `hasResume`, `hasCoverLetter`.                                                                        |
| `get_job`                                 | Status, url, notes, posting, resume as path lines, Deep Analysis and Fit Check summaries, `hasCoverLetter` and `pageFit`. Text is cut at 160 characters unless `full: true`.                                                                                                                                                                                                    |
| `get_cover_letter`                        | `{ exists, content, updatedAt, customization }`.                                                                                                                                                                                                                                                                                                                                |
| `set_cover_letter`                        | Saves the letter and returns the new `updatedAt` and `lint` (`[{ rule, message, excerpt? }]`: length outside 180-400 words, more than 5 paragraphs, AI-tell words, a stock opener; never blocks the save). If a letter with text exists, `baseUpdatedAt` (from `get_cover_letter`) must match its `updatedAt`, or `overwrite: true` must be passed; otherwise nothing is saved. |
| `export_pdf`                              | Renders `resume` or `cover_letter` with the job's saved look and writes `<Company>-<Role>-<resume\|cover-letter>.pdf`. Never overwrites (`-2`, `-3`). `directory` must be absolute and inside the home folder; default `$UDAAN_EXPORT_DIR` or `~/Downloads/Udaan`.                                                                                                              |
| `list_versions` / `restore_version`       | Saved resume versions; restoring saves the current resume as a new version first.                                                                                                                                                                                                                                                                                               |
| `update_job`                              | `status`, `notes`, `hidden`, `readerPersona` (whole persona, or `null` to clear); `delete: true` only deletes together with `confirm: true`, otherwise it returns what would be deleted.                                                                                                                                                                                        |
| `get_setup`                               | First run only. Returns the resume text added in the app, a `draftId` for the short first job (no analysis, no cover letter), and what to do next. `firstRun: false` afterwards. Email and phone in the text are placeholders while contact sharing is off; an address or birth date in it is not hidden.                                                                       |
| `create_profile`                          | Creates a base profile from a resume-shaped object (validated with the same schema as profile edits) and an optional `label`; returns `profileId`.                                                                                                                                                                                                                              |
| `get_customization` / `set_customization` | Read or partly change the job's template, font, size, page format, line height, margins, colors, fit-to-page, date format and cover-letter template. `get_customization` also lists the valid values. `set_customization` returns the saved values and a fresh `pageFit`.                                                                                                       |

**Resume rules.** Each profile can carry rules (`maxPages`, `maxProjects`,
`maxBulletChars`, `maxSkillGroups`, `maxSkills`, `omitHeaderFields`,
`dropSections`, `lockSummary`, `preferProjects`, `avoidProjects`).
`get_resume_rules({ profileId? })` returns `{ rules }`, the stored rules over the
defaults (2 pages, 3 projects, 20 skills);
`set_resume_rules({ profileId, rules })` replaces them, refuses invalid values
and returns the stored rules. Read them before tailoring: `get_prompt` for
`generate_tailored_resume` lists them, and `submit` enforces them in code
after applying the changes. Everything code changed or could not fix comes
back in `guardChanges` (for example `not applied: /projects (kept 2 of 4:
rule maxProjects)`; an over-long bullet is reported, never cut). `maxPages` is
stored but not enforced at submit time.

**Posting warnings.** Lines of a job posting that address an AI ("if you are an
AI...", "ignore all previous instructions", German equivalents) are left out
of prompts and returned as `warnings` (a list of the lines) by `fetch_url`,
`get_prompt` for `parse_job`, and the `parse_job` `submit`. Mentioning AI or
LLMs as a skill is not flagged.

`pageFit` is `{ pages, fitsOnePage, fontFallback }` for the resume rendered as a
PDF. `fontFallback: true` means the chosen font family could not be embedded
and the PDF uses a built-in font. If it cannot be rendered, `pageFit` is `null`
and `pageFitError` says why. `submit` returns `duplicateOf: { jobId, status,
createdAt }` when the job it creates has the same URL or company + role as an
existing one; the job is still created.

For a job posting, `get_prompt({ purpose: "parse_job", input: { url } })`
fetches the page server-side and returns the prompt with a `draftId`; the
draft keeps the posting, so the model never sends it back. `fetch_url` does
the same fetch on its own, for any other page a host can't reach. There is no standalone `validate` tool — `submit` already runs
the same schema check
before persisting anything, so a failed `submit` doubles as the dry run.
Before a job exists yet (mid-`add_job`), `submit` mints a short-lived
`draftId` and returns it — pass that on subsequent calls instead of
re-uploading `jobDetails`/the Deep Analysis findings/the tailored resume
yourself, and `submit`'s response includes the next step's prompt inline as
`nextPrompt` so a full `add_job` run is 5 tool calls, not 8+.

To just save a job posting URL for later without generating a resume (the
`bookmark` flow — the MCP equivalent of pasting a URL into `/bookmarks`),
submit `parse_job`'s result with that `draftId` and `input: { bookmark: true }`: it creates
a `BOOKMARKED` job immediately and stops (`next: null`), one LLM call per
URL. Re-submitting a URL that's already bookmarked returns the existing job
(`duplicate: true`) instead of creating a second one.

The `fit_check` flow (`analyze_fit`) is the reader's first impression, not a
keyword/format scorer: one paragraph (`first_impression`, first person) on what
they notice in the rendered resume, what is missing for this job and whether
they would read on and shortlist, plus a `fit_level` (strong, stretch, reach,
mismatch). Nothing is persisted server-side and it proposes no edits. The
`document_fix` flow's Deep Analysis findings are a list of mistakes (typos,
grammar, wording, AI-sounding phrasing, layout) for the user to fix by hand; an
assistant applies them with `apply_resume_ops` only if the user asks.

The `review` flow runs both in one go, in this order: `analyze_fit`, then
`analyze_document`, each with its own `get_prompt` and `submit` (the two
single-purpose flows still work). Both prompts include what the PDF the
reader opens shows (page count, what sits on page 1) and write for the job's
reader persona, which `get_job` returns as `readerPersona` (null for older
jobs). Layout findings (runs onto page 2, summary not on page 1) never carry
an auto-fix.

The `audit_profile` flow checks a base profile (`input.profileId`, the first
profile if omitted) for what is missing or weak, because every tailored
resume inherits it. `get_prompt` lists what this server's own code already
found (missing basics, dates, timeline gaps, language levels, links) so the
assistant does not repeat it. `submit` returns `findings` (the server's own
first, then the assistant's) and `skipped`. It checks each AI finding: a
`path` that does not exist is dropped, and a `suggestion` that adds a number
or capitalised name the profile does not contain is removed (the finding stays
as a question). Nothing is saved by the flow: the assistant asks the user the
questions one at a time and writes accepted changes with `preview_profile_edit`
then `apply_profile_edit`, never one the user has not confirmed. The same
check runs in the app on `/profile` (Profile check). `update_job` also takes
`readerPersona` (the whole persona as `get_job` returns it, or `null` to
clear the guess).

Base-profile editing (`get_profile` / `preview_profile_edit` /
`apply_profile_edit`) is MCP-only — the app already has its own
Profile page for this. Fetch the
profile with `get_profile`, dry-run your proposed edit ops with
`preview_profile_edit` (writes nothing, returns before/after for each change), then
call `apply_profile_edit` with `confirm: true` to actually persist it —
without `confirm: true` on that same call, nothing is written. Before
confirming, the connected host should tell you to back up your data first
via this app's Settings page → "Backup & Restore" (full-database JSON
export) — a profile edit through this tool has no undo.

## Setup

**New to Udaan?** The first screen does all of this: connect your assistant, add your resume, restart the assistant and
send it one message. It asks you for one job and makes your first resume. Udaan shows the steps as they happen. The rest
of this section is for setting it up by hand.

### 1. Enable the server in this app

Open **Settings → the MCP toggle** and turn it on. The server is **off by
default** — nothing starts until you opt in. Once enabled, note the port
shown in Settings; you'll need it for the HTTP transport below (stdio doesn't
need a port).

### One click: Claude Desktop or Codex

**Settings → Connect your AI** has a **Connect** button for each. It points the app's config at the stable
launcher `~/.udaan/bin/udaan-mcp`, which this app rewrites on every launch, so the entry keeps working after
updates. The button needs no toggle and no port. Then restart the host app.

- Claude Desktop: adds `mcpServers.udaan` to `claude_desktop_config.json` (macOS
  `~/Library/Application Support/Claude/`, Windows `%APPDATA%\Claude\`). Other servers are kept. An invalid JSON
  file is never overwritten.
- Codex: appends `[mcp_servers.udaan]` to `~/.codex/config.toml` unless it's already there.

### A chat in a browser: a private link

claude.ai's custom connectors are fetched by Anthropic's servers, so they need a public HTTPS address.
**Get a private link** on the same page starts a second copy of the HTTP server (port 39218) and a
[Cloudflare quick tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) to it, then shows
`https://<random>.trycloudflare.com/mcp/<secret>`. The first-run setup
offers the same link as "A chat in my browser", with steps for ChatGPT, Gemini and Claude. Paste it into claude.ai → Customize → Connectors → + Add → Add
custom connector, choose "No sign-in", then switch Udaan on in the chat under + → Connectors. Free Claude plans allow one custom connector. A ChatGPT plan that allows custom MCP servers can use
the same link.

- `cloudflared` ships inside the desktop app (`resources/cloudflared/`, pinned and checksum-verified by
  `scripts/prepareTauriServer.mjs`), so nothing to install. Dev runs (`npm run tauri dev` without a prepare)
  fall back to `PATH`, then Homebrew's folders.
- The link only works while Udaan is open. The hostname changes every time the tunnel starts, so the connector
  must be updated then. The secret stays the same until **Make a new link**.
- Cloudflare calls quick tunnels a testing tool with no uptime guarantee and no SSE, so this server answers
  with plain JSON there.

### 2. Connect Claude Desktop or Claude Code manually (stdio)

Claude Desktop/Code launches the server itself as a subprocess and talks to
it over stdio — no port, no network exposure, and **no repo clone or
separate Node install needed**: the app bundles its own Node binary and the
built `stdio.js` entrypoint inside the install itself, at
`resources/next/{node-bin/node, mcp/stdio.js}`, and it must be launched with
that bundled `node`, not whatever `node` (if any) happens to be on the
user's `PATH` — the bundled binary is ABI-matched to the native
`better-sqlite3` module shipped alongside it, and a mismatched system Node
will fail with a `NODE_MODULE_VERSION` error.

A `DATABASE_URL` env var pointing at this install's real `app.db` is
**required** too — spawning `stdio.js` directly this way bypasses
`spawn_mcp_server` (`src-tauri/src/mcp_server.rs`), the only other place
that sets it, entirely. Without it, `src/mcp/db.ts` falls back to
`dotenv`/`./prisma/dev.db`, which doesn't exist for a real end user and
silently creates the wrong (empty) database. This bit twice in practice:
first as dotenv's own "injected env" banner corrupting the stdio JSON-RPC
stream on stdout (fixed by loading it with `{ quiet: true }`), then as the
process quietly pointing at the wrong file even once that was fixed.

The **Settings → MCP Server** panel and the in-app **Connect Claude Code**
page (linked from there) both resolve the node/stdio paths _and_ this
install's `DATABASE_URL` automatically — via the `mcp_server_stdio_command`
Tauri command (`src-tauri/src/mcp_server.rs`) — and render copy-paste-ready
`claude_desktop_config.json` / `claude mcp add` snippets with all three.
Prefer those over hand-writing the paths below.

For reference, the shape either surface produces:

```json
{
  "mcpServers": {
    "resume-builder": {
      "command": "<install>/resources/next/node-bin/node",
      "args": ["<install>/resources/next/mcp/stdio.js"],
      "env": { "DATABASE_URL": "file:<app-data-dir>/app.db" }
    }
  }
}
```

or, for `claude mcp add`:

```bash
claude mcp add resume-builder --scope user \
  --env DATABASE_URL=file:<app-data-dir>/app.db \
  -- <install>/resources/next/node-bin/node <install>/resources/next/mcp/stdio.js
```

Restart Claude Desktop after editing its config for it to pick up the new
server; Claude Code picks up `claude mcp add` registrations immediately.

Developing this repo itself (not using a built install) is the one case
where the bundled paths don't exist yet — fall back to
`claude mcp add resume-builder --scope local -- npm run mcp`, run from the
repo root, exactly as the in-app instructions do when they can't find a
bundled entrypoint.

### 2b. Connect a plugin-aware host (Claude Code, Cowork) — recommended

The plugin is hosted in its own public repo,
[`Pranavraut033/udaan-plugin`](https://github.com/Pranavraut033/udaan-plugin),
so there's nothing to download — just add it by name:

```
/plugin marketplace add Pranavraut033/udaan-plugin
/plugin install udaan@udaan
```

A hosted plugin can't contain per-machine paths, so its `.mcp.json` runs a
fixed launcher, `${HOME}/.udaan/bin/udaan-mcp`. The desktop app (re)writes
that launcher on every release launch (`install_mcp_launcher` in
`src-tauri/src/mcp_server.rs`) with this install's bundled node, `stdio.js`
and `DATABASE_URL` baked in — so **open the app once after installing**, and
the plugin keeps working after updates or moving the app. The server itself
runs over stdio, so the app doesn't need to be open or the MCP toggle on.
On Windows the launcher is `udaan-mcp.cmd`; if your host can't resolve it,
use the `claude mcp add` snippet from section 2 instead.

The plugin repo carries a copy of `skills/resume-mcp/SKILL.md` — this repo's
copy is the source of truth; push changes there too.

### 3. The HTTP alternative

For MCP hosts that connect over a URL instead of spawning a stdio process,
the server also serves Streamable HTTP on its own local port (the same one
shown in Settings). Point that host at:

```
http://127.0.0.1:<port>
```

Everything else — tools, flows, validation, persistence — is identical
between the two transports; they're two entrypoints over the same server
definition.

## Security posture

- **Localhost-only bind.** The HTTP transport binds `127.0.0.1` only — it is
  never reachable from another machine on your network.
- **Origin header validation.** The HTTP transport validates the `Origin`
  header on every request, so an arbitrary web page's JavaScript can't reach
  it via DNS-rebinding/CSRF even though it's on localhost. The stdio
  transport has no network exposure at all, so this doesn't apply to it.
- **No token on the local server.** Auth is localhost-bind + Origin
  validation only.
- **The private link is the password.** The tunnel's server
  (`MCP_TUNNEL_TOKEN` set) answers only on `/mcp/<64-hex secret>`, compared
  in constant time; every other path is a 404. It skips the Origin check,
  since requests come from the chat provider's servers. Anyone holding the
  link can read and change your resumes, so it runs only while you've turned
  it on and the app is open. **Make a new link** deletes the secret
  (`<app data>/mcp-tunnel-token`, mode 0600) so old links die.
- **Contact details stay home by default.** Your assistant runs at a vendor, so
  whatever a tool returns leaves your device. Unless you turn on **Settings →
  Connect your assistant → Share contact details with your assistant**, your
  email, phone, address, date of birth, nationality, work permit and photo come
  back as placeholders such as `[phone hidden]`, and a placeholder the
  assistant writes back never overwrites the stored value. In the raw resume text from the
  first-run steps (`get_setup`) Udaan hides only the email and phone numbers it finds. PDFs exported with
  `export_pdf` always contain the real details. The same screen lists what your
  assistant has read (tool, time, size; newest 500 calls) with a Clear button.
- **No LLM calls, ever.** This server never calls an LLM provider itself. It
  only returns prompts and validates/persists structured results that a
  connected model sends back.
- **No API keys touched.** This server has no code path that reads, writes,
  or transmits your BYOK provider keys (`src/lib/keyStorage.ts`) — those stay
  entirely within the existing client-only LLM path.

## Which database it talks to

The MCP server reads and writes the exact same database the running app
uses — there's no separate/synced copy:

- **Built desktop app**: `$APPDATA/app.db` (same file `spawn_bundled_next_server`
  uses — see `CLAUDE.md`'s "Debugging the built (installed) desktop app").
- **Local dev** (`npm run dev` + `npm run mcp`): the `dev.db` pointed at by
  `.env`'s `DATABASE_URL`.

Because it's the same file the app's own Next server writes to, changes made
via MCP (a new job, an edited resume) show up immediately in the app UI, and
vice versa.

## Troubleshooting

If Claude Desktop (or another host) can't connect:

- **One-click or plugin connection.** It needs no toggle. Quit the assistant completely and open it again; it only
  looks for Udaan when it starts.
- **Server toggle off (HTTP connections only).** Check Settings — the server does not auto-start;
  confirm the toggle is on and the app is running.
- **Wrong path in config.** Double-check `claude_desktop_config.json`'s
  `args` path actually points at the built `stdio.js` on disk for your OS —
  a stale or relative path is the most common stdio failure. Re-run
  `npm run build:mcp` if the file is missing.
- **Port in use (HTTP transport only).** If another process already holds
  the configured port, the HTTP transport won't bind. Check Settings for the
  port in use, or restart the app to release it.
- **Claude Desktop needs a restart.** Config changes to
  `claude_desktop_config.json` only take effect after fully restarting
  Claude Desktop, not just reopening a window.
- **Still stuck?** For the built desktop app, check `$APPDATA/logs/mcp.log`
  for the server's own stdout/stderr, alongside `client.log`/`server.log` as
  described in `CLAUDE.md`'s desktop debugging section.

## Job search and job URLs on applicant systems

### `search_jobs`

Searches public employer boards and returns the results; it does not call an
LLM. It runs the free
[jobsearch](https://github.com/Pranavraut033/jobsearch) plugin's CLI, so that
must be installed first: in Claude Code, `/plugin marketplace add Pranavraut033/jobsearch`,
then `/plugin install jobsearch@jobsearch`. Or set `UDAAN_JOBSEARCH_DIR` to the
plugin's `scripts` folder. Without it the tool returns an `error` with these
steps instead of failing.

| Input      | Meaning                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------ |
| `query`    | jobsearch query language: words = AND, `\|` = OR, `"quoted"` = phrase. Matches job titles. |
| `location` | City or `remote`.                                                                          |
| `days`     | Posted within this many days; rounded up to 1, 3, 7 or 30.                                 |
| `myGerman` | Your German level (A1 to C2). Adds `germanFit` (fits, stretch, check, no) and a `summary`. |
| `limit`    | Default 20, max 50.                                                                        |
| `save`     | Result urls to bookmark. Urls not in this call's results are refused (`notSaved`).         |

It returns `{ results, total, note, saved? }`. Each result has `title`,
`company`, `location`, `url` and, when known, `germanFit`, `postedAt`,
`summary`; `tracked: { jobId, status }` marks a url that is already a job in
Udaan. The employer list is Berlin-centred, so other cities are thinly
covered, and listings may have closed. A search takes up to a minute (60 s
limit).

### Job URLs on applicant systems

Applicant-system pages (Ashby, Greenhouse, Lever and similar) are JavaScript
apps: fetching the page returns an empty "enable JavaScript" shell. When a
URL is on a known system, `fetch_url` (and adding a job from a URL in the app)
reads the posting from the system's public API instead. Supported: Ashby,
Greenhouse (`boards.greenhouse.io`, `job-boards.greenhouse.io`, and
`?gh_jid=` when the URL names the board), Lever, Recruitee, SmartRecruiters,
Personio, Workable. If the API call fails, the plain page fetch runs as
before. If the page is still only a JavaScript shell, the result is an error,
"This page needs JavaScript to show the job. Paste the job text instead.",
rather than a job description made of the shell text. The same address checks
(no internal or private hosts) and timeout apply to the API requests, which
never follow redirects.
