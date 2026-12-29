# Changelog

All notable changes to this project are documented in this file.

## [2.3.1] - 2026-12-29

### Changed

- Project, certificate and publication links print the web address itself, still clickable, instead of a "[Link]", "[Verify]" or "[View]" label. Long addresses break across lines instead of being cut off ([f264644])

### Fixed

- Portfolio template: the PDF left out project links ([f264644])
- Links saved without `https://` now open from the PDF ([f264644])

## [2.3.0] - 2026-12-29

### Added

- First-run setup in a modal: it shows what Udaan does, takes the resume, connects an assistant and hands over. It can be replayed from Settings, and skipping the assistant still sorts the resume into a profile without AI ([8158183])
- Browser chats connect through a private link: ChatGPT with its form values and a picture of the filled-in form, Gemini with the link already filled in, and Claude on the web with a plugin file ([8158183], [8ed8584])
- One message to paste for any other agent, which adds Udaan to its own config ([8158183])
- Sandboxed Mac App Store build variant, behind its own build flag. The direct download is unchanged ([5f870f4])

### Changed

- Settings uses the same connect screens as the first-run setup ([8ed8584])
- One-click connect asks before Udaan adds itself to Claude Desktop's or Codex's config ([8ed8584])
- MCP tool descriptions state plain facts, because ChatGPT flagged the old ones ([8158183])
- Toasts show above modals ([8158183])
- Landing site: hands-on home page, connect step, and merged download and plugin pages ([2b76574], [ed87b99])

### Fixed

- One-click connect replaced an existing Claude Desktop or Codex config when it could not be read; it now stops with an error and leaves the file alone ([3e52fc8])
- The local MCP server accepted only the first agent until a restart; several can now use it at once ([c5a34b9])
- Landing site: contrast, large text and phone-width layout ([9ee2917], [fcfa38b])

### Removed

- Unused form, UI and helper files ([d3b5f61])

## [2.2.0] - 2026-12-27

### Added

- Jobs, bookmarks and cover letters work with no AI set up: a job is saved with a typed title and company and a copy of the base resume, bookmarks use the page's own title and text, and "Write it myself" starts an empty cover letter ([efa4a06])
- Editable job title and company fields on the Add job page; typed values win over what the model parses ([efa4a06])
- "Check without AI" in the Review drawer runs the offline document checks. An existing AI review is never overwritten without a model ([5ba1130])
- The header and Settings show whether Claude Desktop or Codex is connected, and spots that need AI offer a ready-made request to copy ([7590964], [efa4a06])

### Changed

- "Use for new jobs" in the customization panel is now "Use as default" ([e405778])
- The Ollama address is stored outside the OS keychain. A custom address saved by an earlier version is not carried over and must be entered again ([db5cd48])
- Bookmark cards show the full job description in a section that opens on click ([efa4a06])
- Upgraded Next.js to 16.5.3 ([3e23f4a])

### Fixed

- Windows: the bundled servers are started by the right file name and path and without a console window, and are stopped before an update replaces their files ([d7b372e])
- Edits made by a connected assistant or in another window are picked up by an open editor instead of being overwritten by its next save ([8945c46])
- Removing the sample could delete real data; it now deletes only the untouched sample job and profile ([7edbcb8])
- Restoring large backups failed; files up to 500 MB now work ([5505138])
- "Test connection" saves the typed address and key first, so it no longer tests the old ones ([db5cd48])
- Missing gaps below page headers, the profile sidebar scrolling out of view, and old drafts counted as applied on the Jobs page ([858dc2c])
- Landing site: new contact email, and the postal address moved to an imprint page ([88f52c9])

### Security

- The local server refuses requests with an unknown `Host` header, which closes a DNS-rebinding hole that let a website call it ([418ef8e])

## [2.1.0] - 2026-12-22

### Added

- Loading placeholders on the dashboard, bookmarks and documents pages, so the empty state no longer flashes while data loads ([569139b])
- Short CSS-only entrance and press animations, turned down when the system asks for reduced motion ([761d678])
- Landing site: `robots.txt` with the sitemap URL, and SoftwareApplication and WebSite structured data ([8cee2d2], [f5817a7])

### Changed

- One spacing, radius and page-header style across every screen; pages are centred at a fixed maximum width, except the profile canvas ([761d678], [569139b], [46acced], [f28aca2])
- The dashboard is now titled "Jobs" and shows applied, interviews and offer rate in one line instead of three stat cards. The duplicate "Quick Draft" and "Show All Applications" links are gone; "Add job" in the sidebar does the same ([569139b])
- The add-job page drops its "Pro tip" and "How it works" boxes ([569139b])
- Redesigned landing home page and shared shell ([f5817a7])

### Fixed

- A closed drawer in the job editor could show at the right edge behind an open one ([46acced])
- Landing site: the cookie banner covered the hero buttons on wider screens, and the download count included files that aren't installers ([f5817a7])

## [2.0.0] - 2026-12-20

### Removed

- Email tracking, Job Opportunities and the job browser. Updating deletes the stored email accounts, emails and job listings from the local database ([c9835dd], [113a7dc])
- The `list_opportunities` and `dismiss_opportunities` MCP tools ([c9835dd])
- The in-app chat assistant and token analytics ([4df6def])
- Built-in AI providers other than an OpenAI-compatible endpoint or Ollama, plus copy-paste mode. A saved model from a removed provider is cleared and must be picked again ([59e6c6e])
- The Humanizer drawer; the Fit Check drawer is folded into a read-only review ([8c37c0f])

### Added

- MCP tools for jobs, cover letters, customization, resume rules, versions, PDF export and job search: `get_job`, `update_job`, `get_cover_letter`, `set_cover_letter`, `get_customization`, `set_customization`, `get_resume_rules`, `set_resume_rules`, `list_versions`, `restore_version`, `export_pdf`, `search_jobs`, `create_profile`. MCP responses redact private contact details by default ([fc7e417])
- Per-profile resume rules (page count, project and skill limits, header fields to leave off, sections to drop, locked summary, preferred projects), enforced in code on every tailoring path ([8c37c0f], [113a7dc])
- A reader persona guessed from the posting (recruiter, HR, hiring manager, founder) that steers tailoring tone ([8c37c0f])
- The base profile is edited on the resume canvas, with profile checks, undo/redo, a profile switcher and a default look ([d3829b5])
- First-run choices and an in-app sample job ([2cfc2e6])
- A delete-all-data action in Settings ([33793f1])
- A /demo page on the landing site ([6b78ac5])

### Changed

- Settings is flattened into Assistant, Built-in AI and General tabs ([33793f1])
- Customization is saved per job, and new jobs use the profile's default look ([8cf4298])
- Reworked header and navigation ([2cfc2e6])

### Fixed

- The profile toolbar now wraps on narrow windows, and "Leave off" explains what it does ([d8e784a])

## [1.26.0] - 2026-12-19

### Added

- Optional description on education entries, editable on the profile page and inline editor, rendered by every template in DOM, PDF and TXT ([f7c3914])
- A Hobbies & Interests editor on the profile page; tailoring can drop hobbies ([a83a3e6])

### Changed

- Tailoring keeps 2-3 finished, non-generic projects, only skills evidenced in your experience or projects, and drops generic hobbies and low-seniority filler for senior roles ([a83a3e6])
- The red "no AI" box is now a quiet "Connect your AI" button or one-line note; the duplicate dashboard banner is gone ([7d85670])
- Language levels drop a trailing parenthetical ("C1 (Full Professional)" becomes "C1"); the Swiss-grid gutter is narrower ([a83a3e6])

### Fixed

- PDF skill lists printed a stray "-" at line ends, and a lone skills row could orphan onto the next page without its heading ([a83a3e6])
- Info toasts and one company avatar colour had no defined background ([0b40dd3])

## [1.25.0] - 2026-12-16

### Added

- MCP tools to scan job-alert postings by title, company and location, dismiss the ones you reject, and start a tailored application from one: `list_opportunities`, `dismiss_opportunities`, and `opportunityId` in `get_prompt` ([98680f1])
- A search box in the model picker ([6adf8ec])
- Emails and Job Opportunities hide rows older than 28 days until you turn on "Show older"; emails linked to a job always stay visible ([746b393])

### Changed

- AI calls send shorter prompts, and tailoring returns only what changed instead of the whole resume ([6c8a287])
- MCP tools return smaller responses, and tailoring over MCP accepts a patch instead of a full resume ([97fd94b])

### Fixed

- Job Opportunities showed only the newest 300 postings, and Emails only the newest 200; both now cover everything, 100 at a time ([84fb574], [95379a8])
- Job postings fetched from a URL lost their line breaks ([a1ca6f5])
- Anthropic models could reject requests whose response schema went over the API's limits ([6eff91b])

## [1.24.0] - 2026-12-14

### Added

- Get a claude.ai link: a private Cloudflare quick-tunnel URL to the MCP server, so claude.ai in a browser (any plan) can drive Udaan as a custom connector; `cloudflared` ships inside the app, pinned and checksum-verified ([a3f4d82], [9c1a801])
- Copy-paste mode for people using a chat site without connectors (chatgpt.com, gemini.google.com): Udaan hands you the prompt, you paste back the answer ([2d1dd64])
- One-click connect for Claude Desktop and Codex ([ed379c9])

### Changed

- Connecting an AI app is now the default setup path; an API key is optional ([138d779])
- One model picker in the app header (and the job page top bar) replaces the per-page pickers; every fetched model is listed, and Settings now picks models to hide instead of models to show ([6b59143])
- Resume templates regrouped into 19 denser, distinct formats in 5 categories ([5191a37])
- Cover letters consolidated into 4 letterheads matched to the resume's category ([81126b0])
- macOS builds are signed with a Developer ID and notarized, so Gatekeeper no longer needs a bypass ([34bf916])
- Licensed under GPL-3.0-or-later instead of MIT; earlier releases stay MIT

### Fixed

- Building the Intel macOS app on an Apple Silicon host shipped a server that could not start; cross-arch builds are now refused and the Intel build runs on an Intel runner ([b4a8a21], [34bf916])

## [1.23.0] - 2026-10-31

### Added

- Four single-column resume templates: Executive Classic, Swiss Grid, Bold Band and ATS Clean (17 templates in total) ([1c4b719])

## [1.22.0] - 2026-10-29

### Added

- Preview PDF: the exact file that will be exported, drawn with pdf.js inside the app before you download it ([1ef87b4])
- A page-fill hint in the editor when the last page is under 25% full, offering a smaller page size or fit-to-one-page ([1ef87b4])
- A US Letter / A4 page size picker; the Customize panel is regrouped and its controls fixed ([32dc99b])
- Embedded serif equivalents and italic faces for every font, with legacy font names (Georgia, Garamond, Verdana, Trebuchet MS) mapped to them ([8babc70])
- The MCP plugin is now hosted on GitHub: `/plugin marketplace add Pranavraut033/udaan-plugin` + `/plugin install udaan@udaan`; the app writes a stable launcher to `~/.udaan/bin/udaan-mcp` on every launch ([082dee8])

### Fixed

- The exported PDF now matches the editor: same spacing, line heights, two-column margins and page breaks; long experience entries split between bullets instead of jumping whole to the next page ([45cf8c7], [402a86b], [1ef87b4])
- Cover-letter preview and PDF layouts now agree across templates ([bdddddd])
- Exported files are named `First_Last_Company_Resume.pdf` ([1ef87b4])
- Email classification now counts toward token usage like every other AI call ([005565f])

### Removed

- The "Download connector" `.plugin` file export, replaced by the hosted plugin ([082dee8])

## [1.21.0] - 2026-09-21

### Added

- An Emails page listing every tracked email with stage, company and role, filters, hide/unhide, and manual linking to a job; email sync now also runs in the background on a schedule with progress shown in the Sync button ([bc0a92a])
- A Job Opportunities page: job-alert digests (LinkedIn, Indeed, Glassdoor, StepStone, Xing, …) are split into individual postings with source, location and posted date, deduplicated by normalized URL, filterable, and dismissible ([0c70923], [bc0a92a])
- Email classification now extracts the real employer and role (relayed mail such as LinkedIn no longer shows the platform as the company) ([0c70923])
- A dedicated Email AI Model setting, so classification and posting extraction can use a cheaper model than the primary one; it inherits the primary model until chosen ([332d824])
- After Gmail sign-in the success page counts down and launches back into the right app build (stable or canary) through a `udaan://` / `udaan-canary://` deep link, and the app window is raised once the code arrives ([50691bb])

### Fixed

- Backup and restore now include Fit Checks; restoring an older backup without them no longer fails on foreign keys, and multi-MB restores no longer hit the 5s transaction or 1MB Server Action body limits ([9b05dbb])
- The OAuth authorization-code store was duplicated across Next's separate route and server-action bundles, so the code could never be picked up; it is now shared through `globalThis` ([50691bb])

### Changed

- Navigation gains Emails and Job Opportunities; the Find Jobs and Builder entries are hidden from the sidebar ([bc0a92a])

## [1.20.1] - 2026-09-17

### Fixed

- The Connect Gmail button gave no feedback during the up-to-5-minute OAuth callback poll, so it looked frozen; reloading or quitting the app mid-poll also silently abandoned the connect attempt ([69b3614])

## [1.20.0] - 2026-09-17

### Added

- Email job tracking: connect a Gmail account read-only, and recruiting emails are automatically classified and linked to the matching job ([6fae71f])
- A build can bundle a default Google OAuth client so most users can connect Gmail with no per-user setup; Settings' OAuth Client panel becomes an optional override when one exists ([9f77980])
- Privacy Policy and Terms of Service pages on the landing site, including a Google API Services User Data Policy / Limited Use disclosure for the Gmail integration ([9f77980])
- An in-app "What's New" modal replaces the old CHANGELOG-on-GitHub link, shown once per version ([f9ab5cb])

### Fixed

- The email tracker's OAuth/Gmail/classification pipeline ran server-side and called client-only modules that don't exist in Node — connecting always failed silently. Moved the whole pipeline client-side (tokens live in encrypted key storage, never SQLite), per the server-is-database-only rule; also added PKCE + CSRF state, an ESLint import guard, and a boundary test ([cb46e85])
- The OAuth callback page's checkmark rendered as mojibake in the browser due to a missing charset on the response ([9f77980])
- MCP server startup on desktop no longer gets stuck behind a stale port from a prior crashed instance ([45c3ca8])

## [1.19.0] - 2026-09-10

### Added

- A unified Document Size preset (Compact → Spacious) replaces the separate Margins and Font Size pickers — one control drives font size, margins, line height, and spacing together across both the DOM and PDF render engines ([ba40372])
- Support for a custom OpenAI-compatible LLM endpoint (`ProviderType.CUSTOM`) — point the app at any compatible API (e.g. NVIDIA NIM, a local proxy) not on the built-in provider list, configured with a Base URL field in Settings ([5cff59c])
- Dashboard: hide/unhide jobs from the `/` grid without deleting them (a view preference, not a status change — hidden jobs still count toward the stat cards), plus quick fit-level and status filters ([f6ee904], [098b22b])
- Bookmarks: bulk-delete stale bookmarks older than 30/60/90 days ([43a4ee7], [098b22b])
- `docs/FREE_SETUP.md` — a guide to running the whole app for free (OpenRouter free tier, Ollama, MCP) ([b262e19])

### Changed

- Profile page redesigned: fields are now grouped into collapsible accordion sections, and navigating away with unsaved edits prompts a confirmation ([e90cbc6])
- Base profile gains an optional `headline` field ([e90cbc6])
- Bookmarks page redesigned with a fit-detail panel per row and a dedicated toolbar; the fit-result rendering is now shared with the in-editor Fit Check drawer ([43a4ee7], [22abd78])

### Fixed

- `/job/new` no longer loses the fetched job-posting URL when switching to the description tab while editing ([c75ec9c])
- Ollama's model list no longer falls back to a hardcoded guess (`llama2`/`llama3`/`mistral`/`neural-chat`) when Ollama isn't reachable — the Settings status badge previously claimed "Service Detected" even when nothing was running ([e669c4c])

## [1.18.0] - 2026-09-09

### Added

- A manual "Download installer" fallback for when in-place self-update isn't wanted or fails: fetches the matching platform installer to a temp dir and opens it, from the update modal or Settings ([9165a78])

### Fixed

- Auto-update could silently leave the app on the old version with no error shown: the updater treated the download finishing as "safe to restart", but install (extracting and swapping the ~442MB app bundle) still ran afterward inside the same call — restarting mid-install could relaunch into a half-swapped bundle. The update modal now waits for install to actually finish before offering Restart, and every step is logged on both the client and native side (previously nothing was, which is why this kept resurfacing) ([9165a78])

## [1.17.0] - 2026-09-09

### Added

- Fit Check for bookmarks: run a quick fit assessment against your base profile straight from `/bookmarks`, before a resume exists — persisted via `Job.fitCheckId` and shown as a badge on the row ([73d3030])
- Fit Check results now persist and hydrate on reload: the drawer seeds itself from the saved result so a page refresh doesn't reset it back to the splash screen; "Re-run" still clears it deliberately ([73d3030])

### Changed

- Creating a job (`/job/new`) no longer blocks the page on the parse → analyze → tailor pipeline — it now runs in the background (`runJobCreation.ts`) and reports progress/completion through the notification bell, which returns you to `/` immediately ([203de2b])
- Notifications for a finished job now link straight to `/job/[jobId]` ([203de2b])

## [1.16.0] - 2026-08-19

### Added

- **Fit Check** and **Deep Analysis** replace the three separate ATS / Gap / Proofread passes. Fit Check is the decision layer (knockout risks, missing experience, seniority and domain gaps, no apply step); Deep Analysis is the edit layer — one flat `findings[]` where every finding carries a verbatim `original` and a JSON Pointer `path` ([0872d47], [e182ea4], [07ecb7d])
- A **lite/full prompt depth switch** per model (`promptDepthByModel` in `modelStore`, default `full`). Deep Analysis only — the full mode adds the document-wide work small models handle badly (cross-role duplicate detection, provenance diffing, keyword stuffing, job-mismatch); both modes emit the same schema, so nothing downstream branches ([e182ea4], [473ee30])
- Four new table-driven lint checks: brand casing (22-entry table with explicit wrong-form lists), internal consistency, skill-entry merge, and spelling variant ([b6ed94a])
- New `FitCheck` table; `/documents` ranks jobs by fit level instead of a numeric badge ([b798578])
- **`align_resume_terms`** MCP tool — additive-only term alignment verified server-side by `guardAlignOps`, rather than trusting the model ([8aba5d2])
- Settings: add/remove LLM providers from the settings page, export the MCP connector bundle, and a new `/settings/licenses` route ([6768be5])

### Changed

- MCP surface: `analyze_fit` and `analyze_document` replace `analyze_ats`, `analyze_resume_gaps`, `proofread_resume`, and `fix_ats_issues`; flows become `fit_check` and `document_fix`, and the `proofread` flow is deleted. Breaking by intent — no compatibility aliases ([8aba5d2])
- `IntentLabel` enum: `DeepAnalysis`, `FitCheck`, `AlignTerms` replace `Ats`, `GapAnalysis`, `FixAts`; `Proofread` is deleted and its trigger words route to Deep Analysis ([473ee30])
- Both analysis schemas carry `v: z.literal(2)` — stored blobs from before this change fail parse on purpose so the caller re-runs, instead of a `.default()` quietly papering over a shape the schema no longer understands ([0872d47])
- Fit Check moves from the overflow menu into the main FloatingActionBar row, left of Deep Analysis ([bc32697])
- Exported plugin bundles are named `udaan-<version>.plugin` instead of a bare `udaan.plugin`, so downloads across releases are distinguishable ([62b7510])

### Fixed

- A single stale pre-`v:2` analysis row took down the entire job-editor page load: `getResumeByJobId` and `createResume` parsed `atsAnalysis` with a throwing `.parse()` and no fallback. Factored into one shared `safeParseDocumentAnalysis` ([07ecb7d])
- `align_resume_terms` could silently delete resume content: `findingToAlignOp` built a whole-leaf replace for every additive finding, but `DocumentFinding.original` is a verbatim _substring_. It now reads the current leaf, requires an exactly-one occurrence match, and splices only that substring — applied sequentially so two findings on the same leaf compose ([473ee30])
- `guardAlignOps` keyed off the op name and skipped `add` as additive by construction. RFC 6902 `add` on an existing member _replaces_ it, so `{op:"add", path:"/summary"}` performed exactly the rewrite the guard exists to reject. It now keys off what the path resolves to ([8aba5d2])
- `saveFitCheck` write path was missing — the table and read path landed without a writer, so a Fit Check result was never persisted ([8aba5d2])
- Deep Analysis no longer renders a card per no-op finding (`suggestion === original`); a one-line count replaces them, and the visible list is now the single source both the render and the default selection derive from, so a checkbox can't apply to the wrong finding ([bc32697])
- Theme flash on launch eliminated, and live system-theme changes now apply immediately ([c7f2fb4])
- Desktop restart waits for the old server process to exit before starting the new one ([8124527])
- Contrast: `text-rose-700` measured 2.67:1 against the dark-mode surface, with `text-red-600` and `text-green-700` also under 4.5:1. Added `--color-agent-success` / `--color-agent-warning` tokens computed to clear 4.5:1 on both light and dark surfaces ([07ecb7d])
- `migrate-app-db.mjs` never carried indexes — `sqlite_master`'s table SQL omits them and `ALTER TABLE ADD COLUMN` doesn't bring a column's UNIQUE index along, so new `@unique` fields looked correct on a fresh install while silently losing the constraint on every upgraded one ([b798578])
- The brand-casing matcher required more than `\b`: a word boundary matches inside `docker-compose`, `github.com`, and `nodejs.org`, so the first cut would have rewritten a package name and two URLs unattended ([b6ed94a])
- Deep Analysis's own worked example modeled a keyword finding as a bare string appended to `skills`, which is `Skill[]` — an op that would always fail the resume schema and land in `rejected` silently ([473ee30])

### Internal

- The `source: "lint" | "llm"` security property survives the refactor: `guardDocumentAnalysis` (formerly `guardProofreadResult`) re-stamps every client-submitted finding as `"llm"`, and only the server's own `lintResume()` output carries `"lint"` — the label consumers auto-apply without review ([0872d47], [8aba5d2], [473ee30])
- Dropped the planned CEFR language-notation lint check: it contradicts `regionGuidance.ts`, which tells German/EU applicants to use CEFR and never a vague "fluent". Auto-applying an unattended rewrite on a contested question fails the false-positive bar ([b6ed94a])
- Knowledge files, README, MCP skill runbook, `docs/MCP.md`, and the landing page synced to Fit Check / Deep Analysis and the settings redesign ([dfcb5da], [62b7510], [d2658fc])
- Known gap, left as a follow-up: `ResumeWithDetails` doesn't select a persisted `fitCheck`, so the job editor reads back only the chat's transient result on reload ([07ecb7d])

## [1.15.0] - 2026-08-17

### Added

- **Recruiter Skim** replaces the old ATS analysis panel: leads with the requirements that actually end an application (work authorization, a license, a location), then keyword coverage and title alignment, each with a suggested rewrite — no invented "match score" ([888a9d3])
- **Fit Check** (formerly Gap Analysis) gives a blunt, substantive assessment of your fit for a job — missing experience, seniority, and domain gaps a keyword scan can't see — separate from Recruiter Skim's document-level checks ([888a9d3])

### Fixed

- A non-interactive Recruiter Skim row (standalone chat view, no drawer to open) no longer renders as a disabled `<button>`, which a screen reader announced as a disabled action rather than a non-actionable row ([fb93c1c])
- Keyword chips no longer risk a React key collision when the model emits the same term twice in one match bucket ([fb93c1c])
- The Documents page's score badge now says "Not run" instead of a stale "No analysis", and drops the "/ 100" framing — that column ranks jobs against each other, it was never a grade ([fb93c1c])
- The MCP setup card on the landing page no longer overflows the viewport on mobile — a `<pre>` block was widening its parent grid track ([eaf6f7b])

### Internal

- `ATSAnalysisSchema` trimmed to the fields the UI actually renders: dropped duplicate/dead keys (`missing_keywords`, `match_status`, `formatting_issues`, two of four scores, `estimated_score_delta`, redundant `title_alignment` fields) and shortened the LLM prompt to match. Stored rows from before this change still parse — Zod strips the extra fields ([a17ec19])
- Every "ATS Analysis" / "Gap Analysis" label across the app, docs, MCP tool descriptions, and landing page renamed to Recruiter Skim / Fit Check; internal purpose/intent/schema identifiers are unchanged ([888a9d3], [871ded9], [17cba50])
- Knowledge files and README synced to the rebrand ([0d84fbe])

## [1.14.0] - 2026-08-16

### Added

- Three new European resume templates: European Modern, Europass Classic, and French Elegant ([f7b4e1b])
- Cover-letter template selection is now independent of the resume template — pick either separately instead of the cover letter always following the resume's design ([b1fe5e9])
- Template picker redesigned as a grid with background pattern previews and per-template accent colors ([6cf8396])

### Internal

- `rendering.md` and CLAUDE.md/README/landing-page docs synced to the new template count and cover-letter decoupling ([14329e4], [0e213a6])
- Local `template-design-ideas` reference folder gitignored ([81110c0])

## [1.13.2] - 2026-08-16

### Fixed

- Logger no longer misattributes stack traces to its own internal frames once the app is bundled/minified — `client.log` again points at the real call site instead of `logger.ts` internals ([316daff])

### Internal

- Tauri capability list now includes `opener:allow-default-urls`, which the opener plugin needs to hand external links off to the OS's default handler for a given URL scheme ([1115f7a])
- README and docs corrected: LLM provider count (6 → 10 + managed), template count (9 → 10), and platform/download claims that were stale since Windows and Linux builds shipped in v1.13.1 ([c1d0b02], [afcd6aa], [e4fa480])
- Landing page rewritten: the ATS section no longer implies a resume "score" (an ATS is a database, not a judge — matches what the tailoring prompts actually do), added a section on German/EU CV support, and corrected stale platform/template/tool-count claims ([eddc629])

## [1.13.1] - 2026-08-15

### Fixed

- Windows and Linux desktop installers are now built and published in CI — both the manual smoke-build workflow and the release workflow previously ran macOS only ([853c165], [00e36e7])
- Windows build failures fixed: `npm.cmd`/`npx.cmd` now spawn correctly with `shell: true` ([a3ca9ca])
- Linux builds no longer ship a musl-linked binary for `sharp` or llm-core's `rolldown` dependency, which `linuxdeploy`'s AppImage packager couldn't process ([b49976d], [c5f9ffc], [c6e7dec])
- `desktop:build*` scripts now route through the dotenv-wrapped `tauri` script, so `TAURI_SIGNING_PRIVATE_KEY` loads correctly outside `npm run tauri build` ([31c93b4])
- Publishing a release now explicitly triggers the landing page deploy, since `GITHUB_TOKEN`-authored release publishes don't fire the `release: published` event other workflows listen for ([42bdd1a])
- Landing page: corrected screenshot aspect ratios and swapped in the official Apple logo on the download page; removed the stale "Windows and Linux coming soon" footer text now that all three platforms ship ([bd1b065], [1be9893])

## [1.13.0] - 2026-08-14

### Fixed

- macOS desktop builds are now published as separate Apple Silicon and Intel installers instead of one combined universal build, halving each download's installed size ([9c1152a])
- MCP server: `add_job`'s job URL is no longer lost between `submit` calls when a host doesn't re-pass it on the final call ([b6d5648])

### Internal

- Landing site gained dedicated Download, Install, and MCP setup pages — platform downloads are pulled from the latest GitHub release at build time, and install/MCP docs render inline instead of linking out to GitHub ([7e303c8])

## [1.12.2] - 2026-08-14

### Changed

- Resume tailoring now caps skill groups at 5 categories with a 4-skill minimum to stand on their own — smaller categories merge into the closest remaining one instead of staying fragmented ([16a0e50])

## [1.12.1] - 2026-08-14

### Changed

- Cover letter generation moved from a standalone action bar into the shared Generate button on the floating toolbar; Humanize is now available for cover letters too, not just resumes ([9ca1124])

### Fixed

- Cover letter date now uses a region-aware format (DE-style for German/EU jobs, US-style otherwise) and stays consistent across the on-screen preview, PDF export, and TXT export ([765c106])
- Cover letter style dropdown now defaults to the German "Anschreiben" style when the job ad itself reads as German, instead of always defaulting to the standard style ([765c106])
- Cover letter customization panel (Fit to One Page, Heading Style) no longer leaks resume-only controls onto the cover letter, and switching between resume/cover letter now reloads the correct saved customization instead of the previously-loaded document's ([765c106])
- PDF export: full-bleed page backgrounds and solid sidebar fills (Tech Sidebar, Euro Sidebar) are now correctly anchored to the page edges instead of sometimes falling short or overshooting ([3919097])
- PDF export: the "Euro Sidebar" resume template now exports a matching cover letter PDF instead of silently falling back to Modern Minimal ([765c106])
- PDF export could fail entirely on machines where the CSP blocked a font-processing library's WASM fetch ([b0fe84c])

### Internal

- Removed unused per-field resume generation code (dead code, no UI ever called it) ([e6d19f9])

## [1.12.0] - 2026-08-12

### Added

- Nationality and Date of Birth header fields on the base profile (German/EU CV convention) — surface on the profile form, resume header (DOM/PDF/TXT), and prompt context ([43049fc])
- `RichTextEditor` gained an opt-in `autoFocus` prop; the cover letter body editor now focuses automatically when opened ([23df0d9])

### Changed

- Font selection now uses a shared font registry (`src/lib/fonts/registry.ts`) — the font picker shows real per-row specimen previews instead of a static list, and only the weights actually needed are loaded ([09d8014])
- Per-section theme color/heading overrides removed in favor of a single global "Heading Style" control in the customization panel, applied to every section at once ([c8fdd4f])

### Fixed

- PDF export now matches the DOM editor more closely: skill category labels styled as headings, missing experience/project descriptions restored, solid-sidebar heading borders no longer invisible, and a multi-column date-alignment bug ([bee5dcb])
- Desktop app (Tauri/WKWebView): a stale layout on client-side navigation that briefly shifted content left is now masked and corrected automatically ([4347c25])
- Desktop app no longer briefly flashes white on launch ([0d5a254])
- Local Ollama connections and `https:` images were blocked by the content security policy ([d126281])

## [1.11.2] - 2026-08-11

### Fixed

- `applyResumeOps` (used by chat edits, proofread, humanizer, tailor, and the MCP profile-edit tools) falsely rejected every op against the base profile — the schema-validity check compared JSON key order, and the profile's `header` object has a different key order than the schema declares ([e4a925d])

### Changed

- `dist-mcp` now rebuilds as part of `prebuild`, alongside the `llm-core`/`ats-checker` submodule builds, so it can't go stale outside the Tauri desktop packaging flow ([9dafa49])

## [1.11.1] - 2026-08-11

### Added

- Work Authorization header field on the base profile (e.g. "EU Blue Card", "Requires sponsorship") — surfaces on the profile form, resume header (DOM/PDF/TXT), and prompt context; ATS knockout-risk analysis now treats a filled-in value as authoritative status evidence instead of always flagging it as a silent gap ([8d0f942])

## [1.11.0] - 2026-08-11

### Added

- Euro Sidebar resume template — full-height solid sidebar, banded name header, circular photo, stacked skills/languages list, for European/German-style CVs ([91d671d])
- 8 new color presets (Crimson, Amber, Emerald, Cyan, Indigo, Fuchsia, Slate, Brown) ([91d671d])

### Changed

- German/EU resume, cover-letter, and ATS prompt guidance is now the default region fragment (Germany is this app's default market) instead of only surfacing when the job description looked EU-based; conventions expanded to cover format, reading order, telegraphic bullet style, and degree-equivalence notes ([996dc93])

### Fixed

- macOS autoupdate no longer requires a manual reinstall — the app now clears the `com.apple.quarantine` flag on its own bundle at launch and after an update installs, since the ad-hoc-signed build otherwise inherits and repropagates quarantine on every update ([9e54b9c])

## [1.10.0] - 2026-08-10

### Added

- MCP server gained `get_profile`, `preview_profile_edit`, and `apply_profile_edit` tools so a connected host can read and edit the base Profile; edits preview a diff first and only persist once confirmed ([715853b])

### Fixed

- Corrected formatting in the "ATS screening" and "local-first app" blog articles ([77e633b])

## [1.9.0] - 2026-08-09

### Added

- Gap-analysis flow comparing a resume against a job description, available in chat and as an MCP tool ([96beb2d])
- Bookmarks: paste a job URL to save it for later without generating a resume; pasted URLs parse in the background via a queue, and the MCP `submit` tool gained a matching `bookmark` mode ([f971036], [3e414e5], [919e32b])
- Notification system: a persistent bell popover with unread count alongside the existing toasts, both reading from one headless store ([6ce37cf])
- Chat now confirms before a whole-resume tailor/regenerate rewrite instead of applying it silently ([835640a])

### Fixed

- Resume/cover letter state on the job page now resyncs after an external database write instead of going stale ([b84331d])

### Internal

- Brand voice guide and drafted launch posts moved out of this public repo to the private marketing repo ([06eb2c9], [373dde3])
- Drafted three launch blog posts ([a5a3d55])

## [1.8.0] - 2026-08-07

### Added

- Model picker gained per-model temperature and top-p controls alongside the existing reasoning-effort selector ([40201b9])
- Two new skill-section layouts — a two-column accent-ruled grid and borderless label/value columns — join the existing inline/chips/list/table styles ([5b4da4a])
- Resume and cover letter pages now scale to fit the page automatically instead of overflowing ([3dc10b7])
- MCP server gained a `fetch_url` tool so a connected host can pull a job posting's text server-side when its own fetch is blocked (e.g. LinkedIn) ([4ec3eaa])
- Chat and the humanizer now surface a retry action when an AI-proposed edit is rejected, instead of failing silently ([e75dced], [bef1fbb])

### Changed

- Renamed the app from Resume Builder to **Udaan**, with a new sidebar logo ([da12634])

### Fixed

- A job page with no resume yet now auto-creates one from your base profile instead of showing a broken state ([d8ee148])
- Multi-column template layout polish; PDF section borders now render at the correct opacity ([0b1384f])
- PDF section pagination now breaks pages in the right place ([5b4da4a])
- ATS panel's struck-through original text is readable again in both themes ([07e4004])
- Resume text no longer breaks during server-side rendering ([3e64b23])
- Job page no longer re-fetches on every render, fixing a hydration mismatch ([d82019a])
- MCP server now fails loudly instead of silently on an unresolved `add_job` draft ID, and repeats the carry-forward hint ([08b283b])
- Desktop build now always rebuilds the MCP server bundle before packaging, so a built app can't ship a stale MCP server ([1ab0c0a])

### Internal

- Landing marketing site rebuilt as componentized Astro pages with a blog and FAQ, refreshed screenshots/demo clips, and analytics/SEO polish ([217b7c6])
- Synced CLAUDE.md/README/MCP/DISTRIBUTION docs with the skillStyle, MCP tool, and Udaan-branding changes ([631a747])

## [1.7.0] - 2026-07-31

### Added

- Optional MCP server exposing job parsing, tailoring, ATS analysis, cover letter generation, editing, proofreading, and humanizing as tools, so an external MCP host (e.g. Claude Desktop) can drive them on the user's own subscription; opt-in via Settings, off by default, and never touches API keys ([ccabe01])
- The MCP server's `add_job` flow now builds up a job incrementally via a submit-tool draft state machine, and prompt templates skip re-sending resume/job data already shared earlier in the conversation ([77e3611])
- Model picker gained a reasoning-effort selector ([540875d])

### Changed

- AI-driven resume edits (tailoring, proofreading, chat edits, humanizing) now go through a single path-based JSON-Patch editor instead of ad hoc text/array rewrites, so a bad edit op is rejected without blocking the rest of the batch ([588f363])

### Fixed

- Chat-rewritten resume bullets are now verified against their original bullet index and company before being applied ([2a7c161])

### Internal

- Synced CLAUDE.md and README with the JSON-Patch editor and new MCP architecture docs ([9d24346])

## [1.6.0] - 2026-07-28

### Added

- Chat gained a "proofread" intent and floating-action-bar button: a deterministic lint pass runs alongside an LLM proofread pass, auto-applying lint fixes while LLM-judged issues (errors, consistency, unquantified claims) surface in a new review drawer for manual apply ([9e4897c])
- Resume tailoring prompt now enforces stricter field-mapping rules, forbids altering dates/names/metrics, preserves original experience ordering, and prunes stale/irrelevant experience, projects, certifications, and education ([453c434])
- Hallucination checking now also fact-checks projects, certifications, and education against the base profile (previously only summary/headline/skills/experience); resume verification is now opt-out instead of opt-in ([4c04676])

### Fixed

- Tailored/parsed resumes no longer silently hide sections: the base profile's `sectionLayout` is now preserved instead of trusting incomplete model output ([6773d5a])

### Internal

- Synced CLAUDE.md and README with the ats-checker submodule split, proofread pipeline, and EU/German CV work ([5333e3a])

## [1.5.0] - 2026-07-27

### Added

- Chat gained a "Fix all ATS issues" action that applies every open ATS recommendation in one turn instead of one at a time ([997e19f])

### Fixed

- The keychain access notice now reappears after each app update instead of only on first install ([cbd1ac9])

## [1.4.1] - 2026-07-27

### Fixed

- Chat auto-scroll now anchors to the bottom of the message list instead of drifting ([b204ff6])
- Date fields now format consistently in en-US regardless of the system locale ([5a8f97f])
- Reserved the scrollbar gutter in the inline editor canvas, fixing a reflow loop ([3fd93c6])
- Stored ATS analysis is now validated against its schema before use, guarding against corrupt/stale data ([b76cced])
- Tauri dev mode now loads the dev server URL instead of a hardcoded release port ([344ef4d])

## [1.4.0] - 2026-07-27

### Added

- Chat assistant now handles cover-letter regeneration, humanizing, and undo directly as intents, alongside existing resume tailoring/editing ([46bc586])
- Chat now narrates its current stage (classifying, editing, regenerating, ATS-checking, tailoring) as an ephemeral status line, and reports token usage per turn ([e422904])
- Chat messages gained copy and retry buttons, and ATS-aware regeneration now passes through the session's existing analysis instead of discarding it ([e422904], [29b1cd7])
- Chat UI restyled onto the existing agent color tokens instead of inline styles ([29b1cd7])

### Fixed

- Installed apps now auto-migrate their local database schema on launch, so updates that add columns (like v1.3.0's profile photo/hobbies) no longer break existing installs with "no such column" errors ([ca94f10])
- Fixed a kebab-case icon lookup bug where the refresh icon silently fell back to a generic one ([29b1cd7])

## [1.3.1] - 2026-07-26

### Fixed

- Auto-update download always 404'd because the update manifest pointed at the unsuffixed build filename instead of the `_universal`-suffixed one Tauri actually uploads ([df03444])
- The "Check for Updates" button in Settings is now wired up, driving the same update modal as the background auto-check ([df03444])

## [1.3.0] - 2026-07-26

### Added

- Profile photo and a hobbies/interests section for EU/German-style resumes, with per-template photo shape and frame ([cf502ff])
- DE/EU region guidance and an Anschreiben cover-letter style ([4dd2243])
- Writing-guide rules now applied to AI field-generation prompts ([041db64])
- ATS analysis now flags knockout risks and title misalignment, with rewrite coaching ([3bd6ad4])

### Fixed

- Background swatches in the customization drawer now match the resume's true page aspect ratio and color instead of a stretched preview ([7bea55e])
- PDF export no longer clips the background pattern on two-column templates ([3922e19])
- "Fit" zoom now accounts for page height as well as width, so a full page no longer overflows the viewport ([d7966a0])
- Publications, volunteer, and awards sections are now editable, and publication links render as proper editable links ([5d0a0dc])

### Internal

- Bumped `llm-core` submodule pointer ([213ab81])

## [1.2.0] - 2026-07-21

### Added

- Backup and restore for app data from Settings ([6c52932])
- Cover-letter styles and verified resume tailoring in the inline editor ([61f370e])
- Option to skip AI tailoring and copy the base profile directly ([7d9216b])
- Skill category grouping and primary/secondary tiering on profile and resume skills ([1c56da4])
- Humanizer moved into a sidebar drawer with cleaner resume text ([0c9b146])
- ATS scoring now runs on the skip-AI-tailoring path, and client errors are logged to file ([f61d6c8])
- Cover letter hook now prioritizes high-impact, trendy-tech achievements ([19d0921])
- Profile list sections consolidated, with TXT export and delete ([9243b35])
- Chat-based AI edits now persist immediately and surface provider errors ([a69573d])

### Fixed

- Bundled production Tauri app now runs its own server on port 3009 instead of colliding with dev on 3008 ([603846f])
- WebKit flex-collapse bug in the canvas/chat layout ([bdaa9ce])
- API-key encryption now derives from an OS-keychain-backed master key instead of a weaker scheme ([a60b114])
- `libsodium-sys-stable` link failure on newer macOS SDKs ([30a010a])
- CSP is now enforced at the Next.js server and via a per-request proxy nonce, closing gaps in the earlier window-level policy ([8b0efd6], [80b0ce2], [d5d6169])
- Rendered HTML is sanitized and openable link schemes are restricted ([14d72ee])
- Untrusted data fences hardened against prompt-delimiter injection ([fcbe03f])
- SSRF blocked via private/loopback network access in the URL fetcher ([a38bf51])
- Bundled SQLite db is now seeded and server logs captured on first launch ([a808331])
- Duplicate Tiptap extensions removed, silencing an SSR warning ([92c920c])
- Date input on Safari/Tauri no longer relies on the native month input ([dc4808b])
- Token usage no longer persists a redundant raw `costUSD` field ([88c533b])

### Internal

- Bumped `llm-core` submodule to v0.3.0 and adapted to its async client API ([baeb8c3])
- Removed unused `tauri-plugin-stronghold` and `react-quill-new` dependencies ([3352cae], [a70cc70])
- Bundle the exact Node runtime instead of searching the host system ([0310a78])
- Added type-check and lint CI gate on push and pull request ([58ae4ed])

## [1.1.0] - 2026-07-16

### Added

- Animated progress fill on AI-generation buttons ([65109be])
- Header/entry-style layout variants and configurable date formatting for resume templates ([175f6a7])

### Changed

- Product renamed to Udaan ([1faeccf])

### Fixed

- Chat messages now render markdown in a `div` instead of a `p`, fixing invalid nested-block markup ([aa675c8])
- Ollama model multi-select in Settings is now wired up ([9c0eef9])
- The tailoring pipeline now refuses to act on a gutted/empty resume and no longer logs expected missing-API-key errors as failures ([02a4a73])

### Internal

- Seeded LLM API keys from env vars for local web development ([06ac6a1])
- Bumped Next.js, `ats-checker`, and `llm-core`; pinned the Node engine version ([abc9891])
- Landing page now deploys to GitHub Pages on push ([e3e70bb])
- Added `haiku-builder` and `sonnet-builder` subagent definitions ([be85588])

## [1.0.0] - 2026-07-13

Initial release.

### Added

- AI humanizer for resume and cover letter content, with a review modal before applying changes ([3e0aaad])
- Managed LLM provider backed by a self-hosted gateway, for users without their own API key ([93efa5a])
- Resume version history and a new Documents page listing all generated resumes/cover letters ([efa7eb2])
- Astro-based marketing landing page, with refreshed copy and template screenshots ([7018a24], [88f1eb7])
- Skill experience gaps shown in the ATS score panel, comparing required vs. resume years per skill ([ad8911f])
- Inline rich-text editing embedded directly in resume and cover letter templates ([197efab])
- Step-by-step progress shown while generating application materials ([78b5b3d])
- Job descriptions extracted from the in-app browser webview instead of a server fetch ([5806139])
- Zoom controls (fit/100%/+/-) on the document canvas ([1b8e487])
- Achievement strength and matched/missing language analysis panels ([26906a5])
- Confirmation prompt before opening external links in the OS browser ([fa8d82b])
- Bullet/link/language inline-edit fields, an ATS drawer, and a dockable chat side panel ([e96e805], [1a8ee13])
- Custom generation instructions for cover letters ([b705b94])
- Multi-agent resume tailoring pipeline for the chat assistant ([f6996fc])
- New template engine driving DOM, PDF, and TXT rendering from one config, plus 3 new templates (Compact, Two-Tone, Academic) and customizable page backgrounds ([4fd538f], [830a9ba])
- Playwright e2e suite and additional unit test coverage ([1b94e98])

### Fixed

- Untrusted job/profile data now wrapped in delimiters before prompt interpolation, closing a prompt-injection gap ([efaf642])
- Dead Clearbit logo API call and a broken lucide `Link` import ([b00fb32])
- Missing italic font registration that broke italic styling (e.g. the Academic template) ([830a9ba])
- Unstable `DndContext` ids that could cause hydration mismatches ([aa74b07])
- Webhook handler and document page fixes ([66ce49b])
- Step progress button styling ([0f4a23e])
- Segment progress no longer carries over stale state when switching editor steps ([251480c])
- Custom section IDs now use `crypto.randomUUID` instead of a collision-prone generator ([fffda50])

### Internal

- The inline WYSIWYG editor replaced the legacy drag-and-drop job page, which has been removed along with its standalone `/inline` route ([d15c0af])
- Provider base classes, the prompt resolver, and the provider registry extracted into the `@pranavraut033/llm-core` submodule package ([c42b70f])
- Reorganized the PDF template engine, template renderer imports, and inline editor components ([1f6bfd5], [7dbd590], [ff4b664])
- Updated CLAUDE.md, README, and distribution guide ([4d71beb])
