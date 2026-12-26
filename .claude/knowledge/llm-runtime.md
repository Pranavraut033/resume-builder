# LLM runtime — providers, keys, prompts

Read this for: provider/model wiring, API-key storage, prompt registry.

**For the MCP server specifically, read [chat-mcp.md](chat-mcp.md) instead** — it indexes `src/mcp/` and
its shared machinery. This file covers the layer underneath and deliberately does not restate it.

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

The in-app AI is a small optional fallback with exactly two providers, `ProviderType.CUSTOM` and
`ProviderType.OLLAMA` (`src/types/llm.ts`). The managed gateway and copy-paste mode are gone.

- `factory.ts` — registration + resolution. It keeps `import "@pranavraut033/llm-core/providers/register-builtins"`
  (llm-core has no per-provider export, so all 10 builtins still register) plus `customProvider`.
- `index.ts` — barrel; importing it is what triggers registration side effects. Its
  `getAvailableProviders`/`getAvailableProviderTypes` filter llm-core's registry to `ollama` + `custom`, so
  nothing else shows up in Settings, the model picker or `PROVIDER_INFO`.
- `customProvider.ts` — `ProviderType.CUSTOM`, a user-configurable OpenAI-compatible slot for any
  compatible endpoint (e.g. NVIDIA NIM, a local proxy) the built-in provider list doesn't name. Its base URL
  is stored client-side in `localStorage` via `src/lib/llm/customEndpoint.ts` (`getCustomBaseUrl`/
  `setCustomBaseUrl`/`clearCustomBaseUrl`/`validateCustomBaseUrl`) — not the encrypted key store, since it's a
  URL rather than a secret (the paired API key still goes through `keyStorage` like every other provider's).
  `validateCustomBaseUrl` requires `https://`, except `http://` to loopback for self-hosted runtimes (vLLM, LM
  Studio, llama.cpp). The Settings "Built-in AI (optional)" section (`src/components/settings/BuiltInAiSection.tsx`)
  holds its base URL + key fields, next to the Ollama host. The Ollama host is also a plain URL in
  `localStorage` (`getOllamaHost`/`setOllamaHost` in `customEndpoint.ts`); `providers/factory.ts`'s
  `keyResolver` returns it for `ollama` and never calls `keyStorage`, so Ollama alone never raises the
  keychain prompt. `tests/lib/ollamaCoverLetter.live.test.ts` is skipped only when Ollama is not running; with
  Ollama up but its hard-coded `MODEL` not pulled, its 5 tests fail with a 404, which is not a regression.

Known provider ids: `ollama`, `custom`. Display metadata lives in `src/lib/llm/providerMetaInfo.ts`.

`modelStore` persists with `version: 1`; `migrateModelStore` (exported) nulls an `activeModelPair` whose provider was
removed and drops removed providers' `hiddenModelsByProvider` keys and `provider:model` entries from the per-model maps.
Encrypted keys for removed providers stay on disk untouched (cleaning them would trigger a keychain prompt).

## API key storage (`src/lib/keyStorage.ts`)

Exports: `setApiKey`, `getApiKey`, `deleteApiKey`, `listApiKeys`, `isTauriContext`, `setKeychainConsentHandler`.

- **Desktop**: AES-256-GCM encrypted file, key derived from a per-install master key held in the OS keychain
  (`src-tauri/src/keychain.rs`, `keyring` crate). `setKeychainConsentHandler` lets the UI prompt before the
  first keychain touch.
- **Web**: `localStorage`.

Never store a key anywhere else, never put one in SQLite, and never include one in a backup export.

## Operation layer

| File                            | Purpose                                                                                                                                                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/llm/domainOps.ts`      | Free functions per resume-domain operation: parsing, tailoring, cover letter, Deep Analysis (`analyzeDocument`), Fit Check (`analyzeFit`). Provider-agnostic.                                                    |
| `src/lib/llm/llmService.ts`     | High-level entry points built on `domainOps`: `parseJob()`, `parseResume()`, `generateVerifiedTailoredResume()`, `generateCoverLetter()`, `analyzeDocument()`, `analyzeFit()`, `generateApplicationMaterials()`. |
| `src/lib/llm/clientLLM.ts`      | Client-side call plumbing.                                                                                                                                                                                       |
| `src/lib/llm/atsLLMClient.ts`   | ATS-specific client wrapper.                                                                                                                                                                                     |
| `src/lib/llm/verifiedResume.ts` | Tailor → fact-check → at most one correction. Both follow-ups see only the fields tailoring changed, and are skipped when there are none.                                                                        |
| `src/lib/llm/ResumeHistory.ts`  | In-memory resume undo/redo history backing the editor's undo/redo.                                                                                                                                               |

## Prompts (`src/lib/llm/prompts/`)

- `registry.ts` — the `templateRegistry` singleton mapping `PromptPurpose` → template. Templates
  **self-register on import**, so a missing prompt is usually a missing import, not a missing file.
- `types.ts` — `PromptContext`, `PromptPurpose`, `PromptTemplate`.
- `templates/` — one module per purpose (`parsing.ts`, `resume-tailoring.ts`, `cover-letter.ts`,
  `deep-analysis.ts`, `fit-check.ts`, `profile-audit.ts`) with `__snapshots__/` locking rendered
  prompt text. `audit_profile` (`profile-audit.ts`) has no job: `getPromptByPurpose` always passes it the German
  conventions fragment, `resumeFull` is the profile and `profileFindings` lists what code found. App entry:
  `LLMService.auditProfile` → `domainOps.auditProfileWording` → `useProfileAudit`; results go through
  `guardAiFindings` (`src/lib/profile/guardAudit.ts`) before display.
- `lexicon.ts` — shared word-lists interpolated into more than one template (e.g. `AI_TELL_VERBS`, used by
  both `resume-tailoring.ts` and `cover-letter.ts`) — add a shared list here instead of copying it per-template,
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
- **Resume rules** (`Profile.rulesJson`, `src/types/resumeRules.ts`) are enforced by code, not the prompt:
  `applyTailorPatch(base, patch, skipped, rules)` runs a second `applyResumeOps` pass for `maxProjects`
  (`preferProjects`/`avoidProjects` order), `maxSkills`/`maxSkillGroups`, `omitHeaderFields`, `dropSections` and
  `lockSummary`, and reports every change (and any bullet over `maxBulletChars`, never cut) in `skipped`. Callers:
  `guardTailoredResume` (MCP), `domainOps.generateResume`, `verifiedResume.correctResume`; `runJobCreation` reads the
  rules and passes them down. `getResumeRules` (`src/actions/profile.ts`) merges the stored rules over
  `RESUME_RULE_DEFAULTS` (2 pages, 3 projects, 20 skills), so every real profile has rules; `parseResumeRules` alone
  still returns `{}`. The tailoring prompt shows them as a "Rules set by the candidate" block (absent only for an
  empty rules object, as in the snapshots).
- **Reader persona** (`readerPersona`, `src/types/readerPersona.ts`): `parse_job` also returns who reads the
  application, from the posting text only (`ParsedJobSchema`, `templates/parsing.ts`; null when absent or malformed).
  `normalizedFieldsToString` turns it into `readerBlock` (empty for no persona or role "unknown", so those prompts are
  byte-identical); tailoring, cover letter, fit and document analysis use it in place of the fixed reader wording.
  Persona text is untrusted: one quoted line each, through `sanitizeUntrustedText`. It falls back to
  `jobDetails.readerPersona`, so in-app callers need no extra argument; MCP passes it explicitly.
- **Rendered view**: `describeRenderedPdf` (`src/lib/pdf/renderedView.ts`) reads Udaan's own PDF with pdf.js. `rendered`
  in the `analyze_fit`/`analyze_document` context becomes `renderedBlock` (page one capped at 1,500 characters, later
  pages at 800) and feeds `lintResume`'s layout findings, which carry no auto-fix. Never blocks: no view, no block.
- **Posting lines addressed to an AI** are removed by `flagAiAddressedLines()` (`sanitize.ts`) before the
  `jobDescription` goes into a prompt; the MCP tools return them as `warnings`. Mentioning AI/LLM as a skill is not
  flagged.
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
shared by Deep Analysis fixes, the tailor pipeline, and MCP. It uses RFC-6902
JSON Patch (`fast-json-patch`): the model names a JSON Pointer path per op instead of echoing whole
text/arrays back. Each op is re-validated against `ResumeSchema`, and a bad op is rejected **without blocking
the rest of the batch**. Never write a second mutation path.

`src/lib/proofread/` — `lint.ts` (deterministic rule-based checks, merged into Deep Analysis);
LLM-judged issues go to the Review drawer (`ReviewDrawer.tsx`) as a read-only list.
