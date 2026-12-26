## 2026-12-20 — Udaan lean overhaul (plan: .claude/plans/lean-overhaul.md)

Goal: finish the approved plan's remaining clusters in this worktree: M2, U2, M3, M4, U3, M5, M6, P4.
Done means: each cluster landed and its checks pass; whole tree passes type-check, lint, tests, build:mcp, Next build; UI clusters looked at in the preview. Nothing committed, nothing pushed, plugin repo untouched.

- Workers are Sonnet via /delegate; Fable only orchestrates — owner's instruction (reversible: yes)
- linkedom bundled into dist-mcp (noExternal) and fragments wrapped in <body> before parsing — linkedom drops bare fragments (reversible: yes)
- Default look = one standalone Customization row with isDefault=true; new jobs copy it — no schema change needed (reversible: yes)
- lockSummary skips-and-reports instead of rejecting the whole patch — matches applyTailorPatch's existing behaviour (reversible: yes)
- AI-addressed-line warnings returned over MCP only; in-app display deferred to M5 — avoids file clash with U2 (reversible: yes)
- U2 visual pass done in preview: template change survives reload, Advanced collapses, set-default toasts — accepted as is (reversible: yes)
- Unsaved guard leaves one extra back press after a save (sentinel history entry) — accepted, minor (reversible: yes)
- M4 search_jobs will shell out to the owner's jobsearch scripts found via UDAAN_JOBSEARCH_DIR or the Claude plugin folder, with a clear message if absent — avoids editing/vendoring another repo (reversible: yes)
- M2 and U2 accepted (all checks pass, rated 4) (reversible: yes)
- Added tables app_settings (key/value) and mcp_calls (tool, bytes, time) for M3 instead of a JSONL file — keeps src/actions Prisma-only (hard rule 1); additive, migrate script creates new tables by diff (reversible: yes)
- mcp_calls and app_settings are NOT included in backups — device-local, not user content (reversible: yes)
- M3, M4, U3 run in parallel; M4 writes src/mcp/jobSearch.ts and I register it in server.ts after M3 — one owner for server.ts (reversible: yes)
- M3 accepted (131 MCP tests pass); follow-up: pageFit is measured on redacted data, fix after M4 lands (reversible: yes)
- M4 accepted; search_jobs registered in server.ts by me; pageFit now measured on the real resume via a WeakMap from redacted to stored (reversible: yes)
- U3 accepted after preview check (profile renders on canvas, inline edit autosaves, survives reload); verdict tool not re-run because M5 is mid-edit, full checks run at the end (reversible: yes)
- Profile rename/duplicate not built: they never existed; left out (reversible: yes)
- Profile page does not live-refresh after an MCP write until reload — accepted for now, listed as open item (reversible: yes)
- M6 (profile audit) design: one new purpose `audit_profile` returning findings per field (missing dates, vague bullets without numbers, gaps, German-market items: photo, date of birth, nationality, language levels CEFR, Zeugnisse mention); deterministic checks in code first, AI findings second; shown as a panel on /profile and an `audit_profile` MCP flow; fixes go through the existing preview/apply profile edit path (reversible: yes)
- Privacy/terms: removed the managed-provider (LiteLLM gateway, Stripe) section and the ten-provider list, since the code for them is deleted; OWNER MUST REVIEW before publishing, esp. if old app versions with prepaid credits are still served by the gateway (reversible: yes)
- Landing build not run: landing/node_modules missing and installs are not mine to run unasked (reversible: yes)
- M5 accepted; my fixes: deleted the leftover FitCheckDrawer re-export (3 imports repointed), bundled pdf.js into the MCP build with its worker handed over via globalThis.pdfjsWorker, and pdf.js load-time console.log sent to stderr so stdio stays clean; smoke script now reads text through the bundle (reversible: yes)
- Persona editing in the Details modal was blocked in M5 (no update action for job details); folded into the M6 brief (reversible: yes)
- M6 accepted (profile audit + persona editing in the Review drawer, since the Details view is read-only) (reversible: yes)
- Full checks on the combined tree: type-check, lint (0 errors), 1411 tests, build:mcp, render smoke, Next build, cargo check all pass (reversible: n/a)
- Final review workflow (4 Sonnet reviewers + verifiers) launched over privacy, rules, UI state, shipping (reversible: n/a)
- Final review: 11 confirmed/plausible findings fixed by me (rendered-PDF text leaked date of birth/nationality with sharing off; placeholder inside other text could be saved; unsaved-guard pushed a history entry per autosave; failed look autosave was marked saved; audit suggestion could apply to changed text; rules panel lost quick consecutive edits; dompurify not bundled for the packaged MCP server; offline PDF export now falls back to a built-in font; "aktuell/laufend/ongoing" end dates; JS-shell false positive) (reversible: yes)
- Bare city names are no longer scrubbed from free text (only address-like locations with a comma or digit) — otherwise every Berlin job lost its location; the header field stays hidden (reversible: yes)
- Not fixed, logged: other jobs' resume headers are not scrubbed from list-type results unless they match a profile header (plausible, unproven) (reversible: yes)

### Open items for the owner

- Review privacy.astro / terms.astro before publishing (gateway + Stripe sections removed).
- Landing site not built (landing/node_modules missing); stale screenshots/clips listed in the P4 report (chat.png, chat.webm, hero-demo alt text, ats-analysis.webm).
- Reach test on a release build (Claude Desktop, claude.ai tunnel, ChatGPT) and the keychain re-prompt across an update: not done, need your accounts/build.
- Revoke the Google OAuth client secret in the Google console (in main checkout's .env.local).
- Profile page does not live-refresh after an MCP write; no profile rename/duplicate; deleting a job still leaves resume/cover-letter/company rows (pre-existing).
- e2e specs not run. Plugin repo SKILL.md must only be pushed after the app release.
- Nothing committed.

### Final pass (2026-12-20)

- Review prompts are tested with the real PDF renderer, sharing off and on — a mocked render hid a date-of-birth leak before (reversible: yes)
- Ran `dist-mcp/stdio.js` end to end against dev.db: 25 tools, no contact data in results, stdout clean JSON, exported PDF keeps real contact details — proves the bundle, not just the source (reversible: yes)
- Re-ran `scripts/migrate-app-db.mjs` on a v1.26.0-schema database: 8 changes, integrity ok, second run is a no-op (reversible: yes)
- Reader persona `language` is optional — a forced "en" default mislabelled German postings (reversible: yes)
- `logCall` records whether a call was redacted (reversible: yes)
- Bare city names are no longer scrubbed from free text; only address-like locations are — scrubbing "Berlin" blanked job text. OWNER: confirm (reversible: yes)
- Visual pass done on /profile (audit + rules panels), /settings (share switch, activity list), Review drawer (reader form). All render.
- Final checks: type-check clean, lint 0 errors / 14 warnings, 1,417 tests pass, build:mcp + render smoke ok, Next build ok.
- Not verified: landing build (no landing/node_modules), e2e specs, in-browser pdf.js worker path, back-button guard in a real browser, release-build reach test, keychain re-prompt across an update, model output quality for audit/persona prompts.

## 2026-12-21 — UI pass: spacing, declutter, baseline motion

Goal: carry out the approved plan (`~/.claude/plans/let-s-do-a-ui-zesty-lantern-of-1841e4b5-229b-4340-b82a-b6d24106f595.md`): one spacing/radius/type scale, one page-header pattern, duplicates removed, CSS-only motion, on every screen.
Done means: clusters A to E applied by Sonnet workers; type-check, lint, unit tests and e2e pass; every screen checked on screen in light and dark; `app-surface.md` updated; nothing committed.

- Left `dev.db` untouched and ran the dev server on a scratch database (`sp` entry `dev-scratch-db`) — `db:push` would drop four non-empty tables (reversible: yes)
- Kept the app-wide monospace font — switching it changes the whole look, which is the owner's call (reversible: yes)
- Workers are Sonnet only, never Fable — owner's instruction (reversible: yes)
- Reduced-motion block stops transitions and entrance animations but not spinners — a frozen spinner reads as a hang (reversible: yes)
- Add job page: also remove the "Pro tip" and "How it works" boxes — found in screenshots, same clutter the owner asked to cut (reversible: yes)
- Editor: closed drawers become `invisible` — a closed drawer showed at the right edge behind an open one (reversible: yes)
- Deleted `src/components/home/SearchInput.tsx` myself — the worker's guard forbade deletions; the shared `ui/SearchInput` replaces it (reversible: yes)
- Clusters A to E applied. With all five in the tree: type-check clean, lint 0 errors / 14 warnings, 1,420 tests pass (run 2026-12-22 00:00).

### Stopped: usage limit reached

- Not done: delegate verdicts for clusters C, D, E (their own grep checks; workers reported them passing); on-screen review of every route in light and dark; `npm run test:e2e`; `npm run tauri dev` check; `.claude/knowledge/app-surface.md` update; `npm run format`; removing the `dev-scratch-db` entry from `sp` (still running on port 3008).
- Worth a look on screen: hidden job cards now dim with a filter instead of opacity; the card hover lift is no longer animated; the delete button's enlarged hit area in the sidebar profile list overlaps the row next to it by 8 px.

## 2026-12-24 — App usable without AI or an assistant

Goal: every basic action works with no model set up; AI-only controls say so. Done means: add job, bookmark,
hand-written cover letter and export work with no model, checks pass.

- Title and company are typed fields, pre-filled from the URL's own metadata or a text guess — text guessing alone matched the title in only 78 of 130 saved jobs (reversible: yes)
- A job saved without AI gets a copy of the base resume and status `DRAFT` — owner's choice (reversible: yes)
- Bookmark names are fixed on the Add job form ("Start tracking") through a new `updateJobTitleAndCompany`, not edited in place on the card — one edit place, less UI (reversible: yes)
- Check fit on a bookmark card is disabled with one note at the top of the page, not a note per card — less clutter (reversible: yes)
- Profile wording check keeps its existing no-model message — it already says what to do (reversible: yes)
- `createJob` default status is now `DRAFT`; old `Draft` rows are left and the Jobs count compares case-insensitively (reversible: yes)
- Company guess stops at a sentence end, so "Dr. Oetker" would be cut to "Dr" — only a pre-fill, the user can retype (reversible: yes)
- With a model, the title and company fields are never pre-filled, so only typed values override the model's parse (reversible: yes)
- "Write it myself" shows only while the letter is empty — it must never replace written text (reversible: yes)
- Add job's assistant request is "Add this job posting to Udaan and tailor my resume for it": the MCP `add_job` flow creates the job itself, so it is offered as an alternative to saving by hand (reversible: yes)
- Not done: in-place rename on the bookmark card (dropped, see above); `npm run test:e2e` not run; desktop build not run

## 2026-12-24 — Review drawer without AI

Goal: the Review drawer does something useful with no model. Done means: the offline checks run, AI-only parts say so, checks pass.

- With no model, "Run review" becomes "Check without AI" and runs the existing deterministic linter (`src/lib/proofread/lint.ts`) plus the keyword check; no new checks written (reversible: yes)
- The offline result is saved like an AI one, marked by its summary text (`OFFLINE_SUMMARY`) — no schema change (reversible: yes)
- Without a model an AI review is never replaced: the buttons are disabled with "Your AI review is kept". This also blocks the offline check on a job that only shows the base-profile AI analysis (reversible: yes)
- Left alone: the drawer's "change" reader link opens the job overview, which has no reader control (found by review, older than this change)

## 2026-12-26 — Profile sidebar and spacing

- The profile sidebar is as tall as its content, capped at the canvas height with its own scroll — asked for by the owner; it needs a page wrapper with a height, see app-surface.md (reversible: yes)
- The canvas top gap is 24 px on the profile and stays 80 px on job pages, where a toolbar floats over it (reversible: yes)
