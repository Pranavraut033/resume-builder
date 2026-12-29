# App surface — routes, job page, state, styling

Read this for: "where is the page/component for X", adding a route, state management, styling rules,
notifications, bookmarks.

## Routes (`src/app/`)

| Route                | File                                  | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                  | `page.tsx`                            | Home / job list (`JobTableClient.tsx`, components in `src/components/home/`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `/profile`           | `profile/page.tsx`                    | Base profile on the same `DocumentCanvas` as a job's resume, inside `ProfileCanvasProvider`; there are no accordion forms. Its toolbar is portalled into the app header (`AppShell` renders an empty `#page-header-slot` on `/profile`; the page `createPortal`s into it, rendering inline until it mounts). The toolbar holds `ProfileSwitcher`, `DefaultTemplatePanel` (Listbox of templates grouped under sticky category headers; picking one writes the `isDefault` customization), save indicator ("Saved"/"Saving…"/"Couldn't save. Retry"), `UndoRedoButtons` and `ProfileActionButtons` (new, import, export, delete); `ProfileAuditPanel` (inside the provider, header "Profile check · N to fix, M optional"; code findings at once, optional "Check wording with AI" only with a built-in model, else a hint to `/settings#assistant`; opens expanded on first visit per profile via localStorage `udaan.profileAudit.seen.<id>`; clicking a finding scrolls to its canvas entry when it has a `data-item-id`) sit in a side column beside the canvas from `xl` (stacked below it on narrower windows), with `ResumeRulesPanel` ("Resume preferences": segmented choices, "All" = the schema max) above the check. `BaseProfileIntro` explains once that this is the base profile / resume pool (dismissed via localStorage `udaan.baseProfileIntroSeen`). Autosaves 800 ms after the last edit through `updateProfile`; `ProfileEditor` is keyed by profile id, so unmount flushes to its own id. `UnsavedChangesGuard` is dirty while a save is pending or failed. Multi-profile via `Profile.label`. The look is the user's default (`getDefaultCustomization`) and is not editable here; `sectionLayout` is not persisted for profiles, so no Sections drawer. Empty list sections show an "+ Add …" placeholder (`engine/EmptySectionPlaceholder.tsx`, only when `InlineEditProvider` gets `emptySectionPlaceholders`, i.e. no job page). |
| `/job/new`           | `job/new/page.tsx`                    | Create flow: paste JD or URL → parse → tailor → generate. Submitting fires `src/lib/jobs/runJobCreation.ts` and returns to `/` immediately — see below. Has a **bookmark mode**, below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `/job/[jobId]`       | `job/[jobId]/page.tsx` + `layout.tsx` | The Inline Editor — the only job detail implementation. See below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `/documents`         | `documents/page.tsx`                  | All generated resumes/cover letters with version history, across jobs (`getAllDocuments`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `/bookmarks`         | `bookmarks/page.tsx`                  | Saved job URLs not yet turned into applications.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `/settings`          | `settings/page.tsx`                   | One lean page: "Connect your assistant" (`id="assistant"`, `AssistantSection.tsx`: MCP toggle, the setup's own connect screens through `ConnectPanel.tsx`, the running private link, manual setup), "Built-in AI (optional)" (`BuiltInAiSection.tsx`: custom OpenAI-compatible endpoint + Ollama, hidden-model pickers), General Preferences, Backup & Restore, licenses link. A "What's New" modal (`WhatsNewModal.tsx`, gated once-per-version by `WhatsNewGate.tsx`/`versionFlag.ts`) replaced the old CHANGELOG-on-GitHub link, fed by `releaseNotes.generated.ts` (built from `CHANGELOG.md` by `scripts/gen-release-notes.mjs`, run in `predev`/`prebuild`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `/settings/mcp`      | `settings/mcp/page.tsx`               | Server component that only does `redirect("/settings#assistant")` — see `.claude/knowledge/chat-mcp.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `/settings/licenses` | `settings/licenses/page.tsx`          | Third-party license attributions, rendered from a bundled markdown file via `MarkdownBlock.tsx`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

**There is no `src/app/api/` directory.** Data flows through Server Actions only (see
[data-layer.md](data-layer.md)).

`src/app/layout.tsx` → `src/components/AppShell.tsx` holds the providers: `QueryClientProvider`,
theme, toasts, updater.

## The Inline Editor (`/job/[jobId]` + `src/components/job-v2/`)

WYSIWYG inline editing directly on the rendered document. There is no drag-and-drop editor and no `/inline`
route — both were removed.

| File                           | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `InlineJobPageLayout.tsx`      | Owns `activeDrawer` — the **six mutually-exclusive drawers**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `DocumentCanvas.tsx`           | The paged document surface, with zoom controls.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `FloatingActionBar.tsx`        | Inline actions (PDF, Undo/Redo, Customize, Review) + a `⋯` overflow (Sections, History, Download JSON). Review opens `ReviewDrawer` (fit + document findings on one screen). Exports `DrawerName` — the source of truth for openable drawers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `SideDrawer.tsx`               | Shared drawer shell.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `ReviewDrawer.tsx`             | The one Review drawer: "First impression" (`FitCheckResult`: fit level badge + the reader's one-paragraph take) and "Mistakes" (wraps `DeepAnalysisPanel` in `src/components/job/`: a read-only list of `DocumentAnalysisJSON.findings[]` grouped by kind and severity, plus an offline keyword view). Suggestions only: no checkboxes, no apply button. A finding where `suggestion === original` is filtered out at render time. With no model the button reads "Check without AI": it runs only `lintResume()` and saves the result with `OFFLINE_SUMMARY`. `isAiAnalysis()` tells the two apart by that summary, not by findings (an AI run on a clean resume can hold only lint findings), and an AI analysis is never overwritten without a model. |
| `FitCheckResult.tsx`           | Renders `FitCheckJSON` (`fit_level` badge + `first_impression`). Also exports `FIT_LEVEL_META`, the styling map other surfaces (bookmarks, dashboard filters) reuse. Persists via `saveFitCheck`/`JobPageContext.setFitCheck`; `BookmarkCard.tsx` shows the paragraph clipped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `HistoryDrawer.tsx`            | `ResumeSnapshot` version history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `CustomizationDrawer.tsx`      | Colors/fonts/layout for this job's `Customization` — including the template picker grid (`job/TemplateSelector.tsx`, no longer a separate toolbar control) and, for cover letters, an independent template picker ("Same as resume" = null). Also owns the A4/Letter page-size control (new rows default to A4). See [rendering.md](rendering.md) for how templates and cover-letter template decoupling actually work.                                                                                                                                                                                                                                                                                                                                  |
| `GenerateCoverLetterModal.tsx` | Cover-letter generation with tone/style presets from `prompts/coverLetterStyles.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `resume/`                      | The editable primitives: `InlineField.tsx`, `InlineEditContext.tsx`, `EditableText.tsx`, `EditableDateRange.tsx`, `EditableItem.tsx`, `EditableLink.tsx`, `BulletListField.tsx`, `LanguageField.tsx`, `SectionOutlinePanel.tsx`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

**Look changes autosave; text does not.** `JobPageContext` saves the active document's `Customization` row 600 ms
after the last edit (only when it has an `id`), through `updateOrCreateCustomization` — never `updateResume`, which
snapshots version history. Pending saves flush on resume/cover-letter switch and unmount; `customizationSaveState`
(`saved|saving|error`) is exposed, with one error toast per failure streak. The panel's "Set as default for new jobs"
stores the look as the single `isDefault` row (see data-layer.md). `useUnsavedGuard(isDirty, message?)`
(`src/hooks/useUnsavedGuard.ts`) guards unsaved _text_ only — `beforeunload`, in-app link clicks and the browser
back button; `UnsavedChangesGuard` (profile page) is a thin wrapper, `InlineJobPageLayout` uses the hook directly.
The customization panel keeps Template, Font, Colour, Size/Fit to page and Page size visible; the rest sits under one
collapsed "Advanced".

The MCP server's tools and flows are documented in `.claude/knowledge/chat-mcp.md`, not here.

### Fit Check vs. Deep Analysis — the split, and why

Fit Check is the reader's honest 30-second first impression of the rendered PDF: one paragraph
(`first_impression`, first person, as the job's reader persona) plus a `fit_level` that Jobs, Bookmarks and
Documents filter and sort by. Deep Analysis is a proofreading list of mistakes (typos, grammar, wording,
AI-sounding phrasing, layout) with a verbatim `original`, a JSON-Pointer `path` and a suggested rewrite. Both
are suggestions only: the app never applies a finding (`applyResumeOps` is still the only mutation path, used
by inline editing and by MCP hosts when the user asks). The app shows them on one screen (`ReviewDrawer`:
"First impression" and "Mistakes", one "Run review" button, fit first); it is still two schemas and two
purposes. Review reads Udaan's own rendered PDF and writes for the job's reader persona
(`JobDetails.readerPersona`). See
[`.claude/knowledge/llm-runtime.md`](llm-runtime.md) for the schema/prompt side of this split
(`FitCheckSchema` + `DocumentAnalysisSchema`, the `analyze_fit`/`analyze_document` MCP purposes).

**Neither panel renders a 0–100 score, deliberately.** No applicant tracking system exposes a match score to
anyone on the hiring team; the number is a third-party-audit invention, so presenting one is a false claim.
`scores.composite_score` survives in the schema for exactly one reason — `src/actions/job.ts` persists it to
`Job.atsScore` so `/documents` can _rank jobs against each other_ — and that column shows the bare number, not
"n / 100". The user-facing labels are "Fit Check" and "Deep Analysis"; underlying identifiers
(`Job.atsScore`, the `FitCheck`/`ATSAnalysis` tables) are unchanged and are a wire contract with MCP hosts —
rename labels, never ids.

## Bookmarks

A bookmark is **just a `Job` row with `status: "BOOKMARKED"`** (`JOB_STATUSES` in `src/types/job.ts`) — there
is no separate table. `/bookmarks` (`src/app/bookmarks/page.tsx`) composes `BookmarkCard.tsx`,
`BookmarkToolbar.tsx` (search, fit-level chips, and the cleanup control), and `BookmarkQueueStrip.tsx`
(in-flight parse queue) from `src/components/bookmarks/`.

- `/bookmarks` accepts pasted URLs, parsed in the background by `src/store/bookmarkQueueStore.ts`: a Zustand
  queue **capped at 5 concurrent parses** running `fetchJobDescriptionFromUrl()` → `LLMService.parseJob()` →
  `createJob({ status: "BOOKMARKED" })`. A failed item stays queryable with a retry action instead of stalling
  the queue.
- "Start tracking" routes to `/job/new?bookmark=<id>`. In bookmark mode `/job/new` **skips the parse step**
  (details are already persisted) and finishes with `attachGeneratedMaterials()` instead of `createJob()`,
  flipping status to `"DRAFT"`.
- URL dedupe goes through `findJobByUrl`.
- `fetchJobDescriptionFromUrl()` (`src/actions/urlFetcher.ts`) reads known applicant systems (Ashby, Greenhouse,
  Lever, Recruitee, SmartRecruiters, Personio, Workable) from their public APIs via `src/lib/jobs/atsFetch.ts`,
  and fails with "Paste the job text instead" when a page is only a JavaScript shell.
- Each `BookmarkCard` has a **"Check fit"** button — a quick `useFitCheck` run against the base `Profile` (no
  `Resume` exists yet for a bookmarked job), persisted via `saveFitCheckForJob()` straight onto
  `Job.fitCheckId` (there's no `Resume` row to hang it off, unlike the in-editor `saveFitCheck`). The result
  renders via the shared `FitCheckResult.tsx` (shared by the Review drawer and the
  bookmark card).
- The toolbar's cleanup control bulk-deletes stale bookmarks (default 30 days, `CLEANUP_AGE_OPTIONS` in
  `BookmarkToolbar.tsx`) via `deleteBookmarksOlderThan()` — see [data-layer.md](data-layer.md).

## Shell: header and nav

- **Header** (`AppShell.tsx`, not on `/job/*`): the active profile's name as a link to `/profile` ("Set up
  profile" when there are none), then `<ModelSelector variant="compact" />`. Active profile = the id in
  `useProfileSelection()` (localStorage `selected-profile-id`) matched against `getAllProfiles()`; with no
  stored id it is the oldest profile that is not the sample (the sample sorts last in `getAllProfiles()`), same
  fallback as `getProfileById(null)`. There is no search box, bell,
  docs or support link in the header.
- **Sidebar** (`Nav.tsx`): "Add job" button (`/job/new`), then Jobs (`/`), Bookmarks, Documents, Profile,
  Settings; the `NotificationBell` popover and the profile switcher stay.
- **Job top bar** (`InlineJobPageLayout.tsx`): "Saved" / "Saving…" / "Unsaved changes" text from
  `saveStatus` + `isDirtyResume`/`isDirtyCoverLetter`, and an **Export PDF** button that calls
  `onPDFExport` from `JobPageContext` (the same function `FloatingActionBar`'s PDF button calls).

## First run and the sample

`src/components/home/SetupModal.tsx` is the first run: a modal on the dashboard around `SetupSteps.tsx`. It opens by
itself once (`AppSetting` `setup.seen`, so a fresh database always opens it; Settings → Introduction plays it again, and
with a real profile the replay skips the resume screen); after that a card on the dashboard reopens it, or offers the finished
resume. `/job/new` without a real profile redirects to `/` and opens it; with one, a selected sample profile is
deselected. Beside the sample job the "Use my own resume" button opens it. Open state and typed-but-unsaved text live
in `src/store/setupStore.ts`, because the modal unmounts its content on close.

One thing per screen (`useSetupScreen`): intro without any input (`SetupIntro.tsx`: two example jobs that
rearrange the sample person's page), resume (`SetupResume.tsx`: choose, drop or paste), connect, one message to send, then the
finished screen with "Open your resume" and a message for the audit. The job is asked for in the chat, not here.
`SetupPage.tsx` stays mounted beside every screen: one page whose lines are strips on springs. `SetupBody` in
`SetupModal.tsx` decides what lies on it: the example, the drop area, lines of the user's own resume text, then the
finished resume; grey bars while it is empty. The paper is white in both themes, so use fixed colours on it. Strips come from `src/lib/setup/resumeStrips.ts` (display only, never stored).

- **State is derived, never stored in the component** (`getSetupState()`, `src/actions/setup.ts`), because the user
  leaves to restart their assistant. The resume text and first name live in one `AppSetting` row, `setup.material`. The
  first real job with a resume deletes the text; the job id stays until "Open your resume" or "Dismiss".
- **Going on without an assistant** (link on the connect screen): `profileFromText.ts` sorts the resume's lines into a new
  profile without AI, the setup ends, and `/job/new` opens, which saves a job with a copy of that resume. It never drops a line.
- `findFirstName` is a local guess for the greeting only, null when in doubt. Otherwise the profile comes from the assistant.
- **Live steps** come from the `McpCall` names (`submit:<purpose>`, ` failed` appended when refused) through
  `doneStages()` in `src/lib/setup/setupMaterial.ts`. Renaming a tool or purpose breaks them silently.
- "Added to Claude Desktop" only means a config entry exists. An `McpCall` row is the proof that it works.
- **Ways to connect** live in `SetupConnect.tsx`: one click (Claude Desktop, Codex; `AllowConnect` asks first, because it writes to that app's config), "A chat in my browser" (ChatGPT,
  Gemini, Claude or another, through the private link; steps and URLs per chat in `CHATS`, copied from their help pages,
  so they go stale) and "Another agent" (`INSTALL_MESSAGE` points at the public udaan-plugin README).
- **Claude gets a plugin zip** (`src/lib/setup/chatPlugin.ts`, screen `PluginSteps`, `upload` in `CHATS`): the person sees
  the files, downloads and uploads them; pasting the link is the fallback ("Use the link"). Proven on claude.ai on
  2026-12-29: tools worked. The bundled skill did not load in that chat (claude.ai needs code execution on for skills);
  the tools carry enough guidance without it. The zip holds the private link, which changes at every restart.
- **ChatGPT keeps the form.** Uploaded zips with the MCP address (Dec 2026, free EU account) are either marked "Desktop
  only" or, with `"type": "http"` and `requires_local_executor: false`, shown as "connected" while ChatGPT never sends
  the server one request, also with `auth.type: "none"` and in the portable layout. "Connected" there proves nothing: check the tunnel log. The
  form ("Add custom MCP server") did work, up to a finished resume.
- `public/setup/chatgpt-form.webp` is that form filled in (`picture` in `CHATS`), shown over the page in the setup and beside
  the steps in Settings. The private link in it is painted over: never ship a screenshot with a real one.
- **Gemini has no file that holds the link** (Google's help pages, Dec 2026): plugins there are made by Google only, and an
  uploaded zip can hold just a skill (`SKILL.md` in its main folder, no internet access). `filledUrl` in `CHATS` opens
  `gemini.google.com/customize/connectors?mcp_url=<link>` with it filled in; by hand it is Connectors → + Custom. Google's page says US only, 18+, English, personal account, History on, but on 2026-12-29
  it connected and read a job from an account in the EU, so the screen does not say US only.
- `public/resume-mcp-skill.md` is a gitignored copy of `skills/resume-mcp/SKILL.md`, made by `predev`/`prebuild`. Without
  it the download button stays off and the screen points to the link.
- `otherWay` and `chat` in the store say which one it was. In memory only, because the link dies with the app too.
  Stopping the setup also stops the link.
- `readResumeFile.ts` reads PDF, TXT and MD. File drops need `dragDropEnabled: false` in `tauri.conf.json`;
  `ExternalLinkGuard` stops a file dropped elsewhere from replacing the app.
- With no profile selected, `getAllProfiles()[0]` is the default everywhere, and the sample sorts last.
- A search or filter with no hits shows "No jobs match"; a real profile with no jobs shows `NoJobsYet`.

`src/lib/sample/`: `fixtures.ts` (fictional person Katja Brennholz, Berlin; base profile, job, parsed details,
tailored resume, cover letter, Fit Check, Deep Analysis; all parsed by their zod schemas in
`fixtures.test.ts`), `runSampleJob.ts`; its delete action is `src/actions/sampleProfile.ts`.

- `runSampleJob()` creates a profile labelled `Sample (demo)` (`SAMPLE_PROFILE_LABEL`) and one job through
  `createProfile`, `createJob`, `saveFitCheck`; no LLM, no network. It reuses an existing sample (found by the
  profile label in the DB) instead of creating a second. Ids are cached in localStorage `udaan.sample` as
  `{ profileId, jobId }` (read with `useSampleRef()`); the DB, not the key, decides whether a sample exists.
- "Just show me a finished sample" routes to `/job/<id>`. It does not change the selected profile.
- `removeSample()` calls `deleteSample({ profileId, jobId })`, then clears `udaan.sample` and, only if the profile
  was really deleted, the stored profile selection. The ids can point at real rows, so the action deletes the job
  only with `SAMPLE_JOB_URL`, and the profile only with the sample label, `updatedAt` = `createdAt` (never edited), no resume rules
  and no other job. A kept profile is relabelled "My profile" and the banner says so in a toast.
  (`deleteProfile` can't be used: it refuses to delete the last profile.)
- `updateProfile` relabels a sample profile to "My profile" once its name is someone else's, so it stops being the
  sample. A successful restore calls `resyncSample()` and `clearProfileSelection()`: old ids mean nothing after it.
- `home/SampleBanner.tsx` ("This is sample data." + Use my own resume + Remove sample) shows on the dashboard and on the sample
  job page while the key exists.

## Dashboard (`/`)

`JobTableClient.tsx` + `CardGrid.tsx` filter via `FilterBar.tsx` (`src/components/home/`): show/hide hidden
jobs (`Job.hiddenAt`, toggled per-row through `setJobHidden`), hide-rejected, and fit-level chips
(`JobFilters`/`DEFAULT_FILTERS`/`hasActiveFilters()`). Hiding a job is a view preference, not a status change —
a hidden job still counts toward the applied/interviews/offers line in the page header; the filter just excludes it from the grid by default.

## Job creation pipeline

Both `/job/new` and the bookmarks' "Check fit"-adjacent "Start tracking" flow ultimately submit through
`src/lib/jobs/runJobCreation.ts`'s `startJobCreation()` — a fire-and-forget call that runs parse → analyze →
tailor/copy → save **off the page** and reports progress through `notificationStore` (same
progress→success/error pattern as `bookmarkQueueStore.ts`). The page itself returns to `/` immediately instead
of showing an inline step progress bar; `GENERATION_STEPS`/`SKIP_TAILORING_STEPS` describe the steps shown in
the notification text. On success the notification carries `meta: { jobId }`, which is how `NotificationBell`
links back to the created job.

ponytail (from the source): the in-flight run lives only in this module's promise chain — a hard reload
mid-generation loses it silently. Fine for one job in flight at a time on a local desktop app.

## Notifications

`src/store/notificationStore.ts` is a **headless** Zustand store (`notify`/`update`/`dismiss`/`remove`/
`markRead`/`clear`) with two independent views reading from it:

- `src/components/ui/ToastProvider.tsx` — transient toasts; `useToast()`/`pushToast()`.
- `src/components/notifications/NotificationBell.tsx` — persistent sidebar history popover with unread count
  and "Clear all". A notification whose `meta.jobId` is set (e.g. from `runJobCreation.ts`) renders as a link
  to `/job/[jobId]`; others render as plain rows.

## State management

- **TanStack Query** wraps Server Action calls — `useQuery`/`useMutation`, `QueryClientProvider` in
  `AppShell.tsx`. `@tanstack/react-table` (`useReactTable`) drives list views (`ui/Table.tsx`,
  `JobTableClient.tsx`).
- **Changes made elsewhere** (MCP, a second window): queries refetch on window `focus` as well as
  `visibilitychange` (`focusManager` in `AppShell.tsx`). An editor that copies query data into its own state must
  adopt newer data when nothing is waiting to be saved, or its next save writes the old copy back. `/profile`
  remounts its provider (Undo is cleared); `JobPageContext` adopts resume text (as a history entry), cover letter
  and look. After an own save, bring the query cache up to date too, or that stale copy is adopted as "newer", and
  ignore `updatedAt` when comparing. A field that commits on blur must not commit an unchanged value.
  Known gap: a change made elsewhere while this window stays focused is not seen until the next focus or save, so an
  edit in between still overwrites it (no polling, no `updatedAt` check on write).
- **Zustand** (`src/store/`): `modelStore.ts` (selected provider/model + per-model reasoning-effort,
  temperature, top-p), `notificationStore.ts`, `bookmarkQueueStore.ts`, `mcpServerStore.ts`.
- **React context** (`src/contexts/`): `JobPageContext.tsx`, `ResumeEditorContext.tsx`, `ProfileCanvasProvider.tsx`, `ThemeContext.tsx`, `AppUpdaterContext.tsx`. `ResumeEditorContext` (`useResumeEditor()`) is the slice the canvas, engine, inline fields and `SectionOutlinePanel` read: `resume`, `customization`, `contentType`, `historyRef`, `updateResumeState`, `updateCustomizationState`, `undoResume`, `redoResume`. `JobPageProvider` and `ProfileCanvasProvider` both provide it; job-only state stays in `useJobPageContext()`, and `useJobPageContextOptional()` is null outside a job page (`DocumentCanvas` skips the cover letter, `PageFillHint` renders nothing). Resume edits on both pages go through `InlineEditProvider` → `updateResumeState`.
- **Model picker** (`ModelSelector.tsx`): exactly one button (`variant="compact"`) in the app header (always on; `AppShell.tsx`) and the job page top bar (`InlineJobPageLayout.tsx`). Everywhere else uses the default `variant="note"` — a one-line "Using X · Change" that opens the same modal. With no model configured they become a neutral "Connect your assistant" link button and a one-line muted link, both to `/settings#assistant`; never add another prompt or banner for it. **AI is optional** (2026-12): Add job, bookmarks and the cover letter work with no model (`src/lib/jobs/manualJobDetails.ts` builds the `JobDetailsJSON` from typed title/company + the pasted text; Add job saves a copy of the base resume; the cover letter modal has "Write it myself"). A control that does need AI is disabled (the Review drawer runs its offline checks instead), and the note variant takes `askAssistant="…"`: with no model it reads "Needs AI." plus either the connect link or, when an assistant is connected (`mcpServerStore.connectedApps`), a copyable request for it. Only use request texts the MCP server has a flow for (`src/mcp/flows.ts`). The modal lists every fetched model minus `hiddenModelsByProvider` (`getVisibleModels` in `modelStore.ts`), with a search box; Settings' per-provider `MultiSelect` picks models to **hide**, not show.
- **Headless UI `Combobox`**: options select on **mousedown**, so tests need `fireEvent.mouseDown` (`fireEvent.click` does
  nothing). It also rewrites the input from `displayValue` after a pick; in a list that stays open (`Combobox.Options static`),
  return the query (`displayValue={() => query}`) or the box goes blank while the filter keeps the old text.
- **Hooks** (`src/hooks/`): data — `useProfileQuery`, `useJobPageDataQuery`, `useProfileSelection`,
  `useDeleteJob`; LLM actions — `useGenerateCoverLetter`, `useDeepAnalysis`,
  `useFitCheck`; rendering — `useBlockPaginator`, `useResolveCustomization`; UI — `useEscapeKey`,
  `useHideOnScroll`, `useFakeProgress`, `useNavigationOnProfileChange`; desktop —
  `useAppUpdater`.
- **`react-hooks/set-state-in-effect` is an ESLint error here.** Don't reset state in a `useEffect` when an
  input changes: render a child keyed by that input (e.g. `key={requestId}` on the child).
  For a `localStorage` flag, read it with `useSyncExternalStore` and a server snapshot (see
  `useProfileSelection`).

## Styling

Tailwind CSS v4. Shared design tokens live in `src/styles/global.css` inside an `@theme {}` block — define new
tokens there so Tailwind generates utility classes (e.g. `bg-brand-primary`).

**Dark mode is resolved in JS, not by `prefers-color-scheme`.** `ThemeContext.tsx` always stamps a resolved
`data-theme="light"|"dark"` on `<html>` — including for the `"system"` preference, resolved once via
`matchMedia` — and `global.css` keys its `@custom-variant dark` and dark-token overrides off that attribute,
not a media query. `layout.tsx` also inlines a pre-hydration `<script>` that stamps the same attribute before
first paint, to avoid a flash of the OS theme while React boots; keep it in sync with `ThemeContext.tsx`'s
`STORAGE_KEY`/resolution logic if either changes.

**Do not** use inline `style={{}}`, `var()` inside class strings, or arbitrary `[--token:value]` declarations
in JSX. `src/lib/cn.ts` is the class-merging helper. The `tailwind-ui-designer` skill
(`.claude/skills/tailwind-ui-designer/SKILL.md`) enforces this — invoke it for UI work.

Shared UI primitives live in `src/components/ui/`; form controls including the rich-text editor in
`src/components/form/` (`RichTextEditor/`). Reuse these instead of hand-rolling a page's own version:
`PageHeader` (title row), `SearchInput`, `Skeleton` (show it while a list query `isLoading`, so the empty state
never flashes), `SegmentedControl` (its sliding pill supports 2-5 options; add to `PILL_WIDTHS`/`PILL_OFFSETS`
for more).

**Page width**: `AppShell.tsx` centres every page in `max-w-6xl` except `/profile`, which needs the full width
for its canvas. Don't add a second page-level max width. That wrapper must keep `xl:h-full` on `/profile`: without
a height the page's own `h-full` resolves to auto, the canvas and side column stretch to the whole document and
scroll away, and "Fit" zoom stops fitting. `DocumentCanvas` reserves 80 px at the top only on job pages, for
`FloatingActionBar`; its `CANVAS_PADDING_Y*` constants must match its padding classes.

**Vertical gaps**: never put `mb-0` (or any `mb-*`) on a child of a `space-y-*` parent. Tailwind v4 makes that gap
with the child's own bottom margin, so the class silently removes it.

**Motion is CSS only**, in `global.css`: `--ease-out` overrides Tailwind's default, `.stagger-in` on a parent
fades its children in (table rows fade without moving), and `hit-area` enlarges a small icon button's click
target by 8 px, so keep neighbours clear of it. The `prefers-reduced-motion` block stops transitions and
entrance animations but leaves spinners running on purpose: a frozen spinner reads as a hang.

## External links

`src/components/ExternalLinkGuard.tsx` intercepts anchor clicks app-wide and confirms before opening an
external URL via `src/lib/externalLink.ts` (`tauri-plugin-opener` on desktop, `window.open` on web) rather
than navigating in-app.
