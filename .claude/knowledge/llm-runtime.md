# LLM runtime — providers, keys, prompts, token tracking

Read this for: provider/model wiring, API-key storage, prompt registry, token accounting.

**For the chat assistant and MCP server specifically, read [chat-mcp.md](chat-mcp.md) instead** — it indexes
`src/lib/llm/chat-bot/` + `src/mcp/` and their shared machinery. This file covers the layer underneath and
deliberately does not restate it.

## The hard rule

**LLM calls only ever run client-side** (`src/lib/llm/`, incl. `clientLLM.ts`) so API keys never leave the
client / Tauri secure storage. A server-side LLM call is a design violation. `src/mcp/*` never calls an LLM
either — it serves prompts and validates responses that an external host's model produced.

## Submodule packages

Two workspace-local packages, consumed via `file:` deps and **built by `predev`/`prebuild`** before
`next dev`/`next build` run. If you see stale types from either, re-run the build.

| Package                      | Path                    | Contains                                                                                                                   |
| ---------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `@pranavraut033/llm-core`    | `packages/llm-core/`    | Provider base classes (`LLMProvider`, `OpenAICompatibleProvider`), prompt resolver/validation, `ProviderFactory` registry. |
| `@pranavraut033/ats-checker` | `packages/ats-checker/` | ATS scoring/parsing logic.                                                                                                 |

## Providers (`src/lib/llm/providers/`)

App-local providers extend the `llm-core` base classes and **self-register via `ProviderFactory`** — never
instantiate a provider class directly, always go through the factory.

- `factory.ts` — registration + resolution.
- `index.ts` — barrel; importing it is what triggers registration side effects.
- `managedProvider.ts` — `ManagedProvider`, an OpenAI-compatible provider pointed at the self-hosted LiteLLM
  gateway in `server/llm-gateway/`, for users without their own key (paid, prepaid credits). Same client-only
  call path as BYOK; the gateway only proxies upstream.
- `manualProvider.ts` — `ProviderType.MANUAL`, "copy-paste mode" for browser-chat users with no API key.
  It makes no network call. `runStructuredLLM`/`runLLM` push the prompt (plus `z.toJSONSchema` for structured
  calls) to `src/store/manualBridgeStore.ts` (a FIFO queue, because `generateApplicationMaterials` asks in
  parallel) and await the user's paste via `src/components/llm/ManualBridgeDialog.tsx` (mounted in `AppShell`).
  A paste that fails JSON/zod is re-queued with the error and the previous paste. Cancel → `AbortError`. Usage
  is always zero tokens. `getEmailModelPair` never falls back to it: background email classification would pop a
  dialog per email. It's enabled from `/settings/mcp` ("Use copy-paste mode": `setSelectedModel`). It's not listed among Settings' key providers (`requiresAuth: false`).
- `customProvider.ts` — `ProviderType.CUSTOM`, a user-configurable OpenAI-compatible slot for any
  compatible endpoint (e.g. NVIDIA NIM, a local proxy) the built-in provider list doesn't name. Its base URL
  is stored client-side in `localStorage` via `src/lib/llm/customEndpoint.ts` (`getCustomBaseUrl`/
  `setCustomBaseUrl`/`clearCustomBaseUrl`/`validateCustomBaseUrl`) — not the encrypted key store, since it's a
  URL rather than a secret (the paired API key still goes through `keyStorage` like every other provider's).
  `validateCustomBaseUrl` requires `https://`, except `http://` to loopback for self-hosted runtimes (vLLM, LM
  Studio, llama.cpp). The Settings "Base URL" field (`ProviderCard.tsx`) only renders for this provider type.

Known provider ids: `openai`, `anthropic`, `gemini`, `grok`, `perplexity`, `ollama`, `groq`, `mistral`,
`deepseek`, `openrouter`, `managed`, `custom`, `manual`. Display metadata lives in `src/lib/llm/providerMetaInfo.ts`.

## API key storage (`src/lib/keyStorage.ts`)

Exports: `setApiKey`, `getApiKey`, `deleteApiKey`, `listApiKeys`, `isTauriContext`, `setKeychainConsentHandler`.

- **Desktop**: AES-256-GCM encrypted file, key derived from a per-install master key held in the OS keychain
  (`src-tauri/src/keychain.rs`, `keyring` crate). `setKeychainConsentHandler` lets the UI prompt before the
  first keychain touch.
- **Web**: `localStorage`.

Never store a key anywhere else, never put one in SQLite, and never include one in a backup export.

## Operation layer

| File                              | Purpose                                                                                                                                                                                                                                                                                       |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/llm/domainOps.ts`        | Free functions per resume-domain operation: parsing, tailoring, cover letter, Deep Analysis (`analyzeDocument`), Fit Check (`analyzeFit`), humanizer. Provider-agnostic.                                                                                                                      |
| `src/lib/llm/llmService.ts`       | High-level entry points built on `domainOps`: `parseJob()`, `parseResume()`, `generateVerifiedTailoredResume()`, `generateCoverLetter()`, `analyzeDocument()`, `analyzeFit()`, `humanizeContent()`, `generateApplicationMaterials()`.                                                         |
| `src/lib/llm/clientLLM.ts`        | Client-side call plumbing.                                                                                                                                                                                                                                                                    |
| `src/lib/llm/atsLLMClient.ts`     | ATS-specific client wrapper.                                                                                                                                                                                                                                                                  |
| `src/lib/llm/verifiedResume.ts`   | Tailor → fact-check → at most one correction. Both follow-ups see only the fields tailoring changed, and are skipped when there are none.                                                                                                                                                     |
| `src/lib/llm/ResumeHistory.ts`    | In-memory resume undo/redo history backing the chat `undo` intent.                                                                                                                                                                                                                            |
| `src/lib/llm/tokenTracker.ts`     | Records usage per call, persisted through the `tokenUsage` server action. Understands cache-read/cache-creation and reasoning tokens per provider (see `TokenUsage` in [data-layer.md](data-layer.md)).                                                                                       |
| `src/lib/llm/emailClassifier.ts`  | Client-side classification of a synced email into `EmailClassificationSchema` (recruiting email? company, stage, etc.) for the email tracker — see `JobEmail` in [data-layer.md](data-layer.md).                                                                                              |
| `src/lib/llm/listingExtractor.ts` | Client-side extraction of the individual postings from a job-alert digest email (LinkedIn/Indeed/…) into `JobListing` rows; regex fallback when no model is configured or it returns nothing — see [data-layer.md](data-layer.md) and [docs/EMAIL_TRACKING.md](../../docs/EMAIL_TRACKING.md). |

**Email AI model.** The email classifier and listing extractor both call `useModelStore.getState().getEmailModelPair()`
(`src/store/modelStore.ts`), which returns the dedicated `emailModelPair` if set and otherwise the app-wide
`activeModelPair`. It is edited via `ModelSelector scope="email"`; picking one never touches the primary model, and
`setEmailModel(null, null)` resets it to inherit.

## Prompts (`src/lib/llm/prompts/`)

- `registry.ts` — the `templateRegistry` singleton mapping `PromptPurpose` → template. Templates
  **self-register on import**, so a missing prompt is usually a missing import, not a missing file.
- `types.ts` — `PromptContext`, `PromptPurpose`, `PromptTemplate`.
- `templates/` — one module per purpose (`parsing.ts`, `resume-tailoring.ts`, `cover-letter.ts`,
  `deep-analysis.ts`, `fit-check.ts`, `humanizer.ts`) with `__snapshots__/` locking rendered prompt text.
- `lexicon.ts` — shared word-lists interpolated into more than one template (e.g. `AI_TELL_VERBS`, used by
  both `humanizer.ts` and `cover-letter.ts`) — add a shared list here instead of copying it per-template,
  which is how they drifted before.
- `sanitize.ts` + `injection.test.ts` — **untrusted/user-supplied data is wrapped in delimiters before
  interpolation to block prompt injection.** Any new template interpolating job-description or profile text
  must go through this; `injection.test.ts` is the guard.
- `regionGuidance.ts` — region-specific CV conventions (EU/German photo, DOB, nationality) for the tailoring
  prompt; also exports `isGermanEuJob()`, the same DE/EU region signal as a plain boolean for non-prompt
  callers (cover-letter date format, cover-letter style default).
- `coverLetterStyles.ts` — selectable tone/style presets surfaced in the cover-letter action bar, plus
  `resolveDefaultCoverLetterStyle()` — defaults to `anschreiben` when the job is DE/EU **and** the job ad text
  itself reads as German (word-list heuristic, not a language detector), otherwise `standard`. Always
  overridable in the dropdown.

### What each call sends and returns (token budget)

Don't undo these without measuring; each removed a real cost or bug.

- **Job parsing** returns `JobExtractionSchema` (`src/types/jobExtraction.ts`), not the stored `JobDetailsSchema`.
  `toJobDetails()` maps it, and cuts the description out of the source text using two short verbatim markers, so the
  model never writes the posting back. "Not stated" is `""`/`[]`, not null: **Anthropic rejects a constrained schema
  with more than 16 union-typed or 24 optional fields** (`src/types/llmSchemaLimits.test.ts` guards this).
- **Tailoring** returns a `TailorPatchSchema` (`src/lib/resume/tailorPatch.ts`), only what changes, by index into the
  base resume. `applyTailorPatch()` turns it into `applyResumeOps()` ops. Dates, employers, job titles, contact details,
  photo and layout can't be changed because the patch can't name them.
- **Job context** for every later call is `jobDetailsToCompactPositional()`: a few labelled lines plus the posting. The
  structured fields are only sent when the posting is too short to stand alone.
- **Resume context** has three forms: `resumeFull` (untruncated path lines, for quoting and naming exact paths),
  `baseProfile` (`resumeToIndexedText()`, for editing by index) and `resume` (compact, for reading).
- **`header.photoDataUrl` must never reach a prompt.** It is up to ~450k characters of base64. `injection.test.ts` checks.

Per-field resume generation (`generate_summary`/`generate_experience`/`generate_skills`/`generate_projects`/
`generate_education`, `src/lib/contextExtractor.ts`, `src/lib/fieldPromptSystem.ts`,
`llmService.generateFieldText()`) was removed as dead code — no UI ever called it. Don't reintroduce a
field-level `PromptPurpose` without wiring a caller first.

## Applying model output to a resume

`src/lib/resume/editor.ts`'s **`applyResumeOps()` is the single deterministic path-based resume mutator** —
shared by Deep Analysis fixes, humanizer, chat edit, the tailor pipeline, and MCP. It uses RFC-6902
JSON Patch (`fast-json-patch`): the model names a JSON Pointer path per op instead of echoing whole
text/arrays back. Each op is re-validated against `ResumeSchema`, and a bad op is rejected **without blocking
the rest of the batch**. Never write a second mutation path.

`src/lib/proofread/` — `lint.ts` (deterministic rule-based checks, auto-applied) and `applyFixes.ts`;
LLM-judged issues go to `DeepAnalysisDrawer.tsx` for review. `src/lib/humanizer/` holds the humanizer helpers.

## Mock interview — current state

On `main` there is only `INTERVIEW_PROMPT` (`src/lib/llm/chat-bot/prompts/interviewPrompt.ts`), the chat
`interview` intent's prompt: interview-prep Q&A and STAR structuring, explicitly forbidden from editing the
resume. The fuller mock-interview feature (a `/practice` route, `interviewSession.ts`) lives on the
`feature/mock-interview` branch and **does not exist on `main`** — do not cite those paths here.

Its intended knowledge base is drafted outside this repo at
`/Users/pranavraut/Documents/Workspace/interview-kb/playbooks/interview-playbook.md` and is not wired into any prompt
yet. Design decision on record: ground it via an on-demand retrieval tool, **not** by stuffing the playbook
into every turn's system prompt (small/local models this app supports have short effective context and poor
mid-context recall).
