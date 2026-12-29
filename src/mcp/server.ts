/**
 * MCP server definition — the tools that let an external LLM (Claude Desktop,
 * etc.) drive this app's resume flows using its OWN reasoning. This module
 * never calls an LLM and never touches an API key: it only serves prompts
 * already built by this app's existing prompt system, and validates/
 * persists whatever structured JSON the external LLM sends back.
 *
 * Every tool handler is exported as a plain async function taking an
 * explicit `McpDeps` bag instead of reaching for the real DB/action
 * functions itself — `buildServer()` wires the real ones in, tests inject
 * fakes. See `tests/lib/mcp/` for the guard/flow/submit/apply_resume_ops
 * coverage; transports (`stdio.ts`/`http.ts`) are intentionally not
 * exercised here.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getValueByPointer } from "fast-json-patch";
import { z } from "zod";

// Side-effect import: extract_fields_to_edit self-registers on module load
// only (it lives in src/lib/llm/prompts/, not the templates/
// barrel src/lib/llm/prompts/index.ts already imports) — without this,
// templateRegistry.getByPurpose("extract_fields_to_edit") returns undefined
// and get_prompt/submit would 404 on it. keywordMappingPrompt.ts no longer
// registers a PromptTemplate (fix_ats_issues is gone — align_resume_terms
// is a TOOL now, not a get_prompt purpose); it's imported below purely for
// AtsFixMappingSchema/mappingsToResumeOps, this tool's argument contract.
import "@/lib/llm/prompts/extractFieldsToEdit";

import {
  createProfile as dbCreateProfile,
  getAllProfiles,
  getProfileById,
  getResumeRules as dbGetResumeRules,
  setResumeRules as dbSetResumeRules,
  updateProfile as dbUpdateProfile,
} from "@/actions/profile";
import { getSetupState } from "@/actions/setup";
import { fetchJobDescriptionFromUrl } from "@/actions/urlFetcher";
// src/lib/db/job.ts, not src/actions/job.ts: the actions file imports
// next/cache, which this bundle must never pull in (see db/job.ts's header).
import {
  createJob as dbCreateJob,
  deleteJob as dbDeleteJob,
  findJobByUrl as dbFindJobByUrl,
  getAllJob,
  getCoverLetterByJobId,
  getJob,
  getResumeByJobId,
  getResumeSnapshots as dbGetResumeSnapshots,
  restoreResumeSnapshot as dbRestoreResumeSnapshot,
  saveAtsAnalysis as dbSaveAtsAnalysis,
  setJobHidden as dbSetJobHidden,
  updateCoverLetter as dbUpdateCoverLetter,
  updateJobNotes as dbUpdateJobNotes,
  updateJobReaderPersona as dbUpdateJobReaderPersona,
  updateJobStatus as dbUpdateJobStatus,
  updateOrCreateCustomization as dbSaveCustomization,
  updateResume as dbUpdateResume,
} from "@/lib/db/job";
import { PromptContext, PromptPurpose, PromptSystem } from "@/lib/llm/prompts";
import { EditFieldOutputSchema } from "@/lib/llm/prompts/extractFieldsToEdit";
import {
  AtsFixMapping,
  AtsFixMappingSchema,
} from "@/lib/llm/prompts/keywordMappingPrompt";
import { flagAiAddressedLines } from "@/lib/llm/prompts/sanitize";
import { ParsedJobSchema } from "@/lib/llm/prompts/templates/parsing";
import { describeRenderedPdf, RenderedView } from "@/lib/pdf/renderedView";
import { prisma } from "@/lib/prisma";
import { auditProfile } from "@/lib/profile/auditProfile";
import { findingsToPromptLines } from "@/lib/profile/guardAudit";
import { lintCoverLetter } from "@/lib/proofread/coverLetterLint";
import { applyResumeOps, resumePathLines, ResumeOp } from "@/lib/resume/editor";
import { TailorPatch, TailorPatchSchema } from "@/lib/resume/tailorPatch";
import { SAMPLE_PROFILE_LABEL } from "@/lib/sample/fixtures";
import { findContact, maskContact } from "@/lib/setup/setupMaterial";
import {
  AVAILABLE_COVER_LETTER_TEMPLATES,
  AVAILABLE_FONTS,
  AVAILABLE_TEMPLATES,
  resolveCoverLetterTemplate,
  SanitizedCustomization,
  validateCustomization,
  VALID_FONT_SIZES,
  VALID_LETTER_SPACINGS,
  VALID_MARGIN_SIZES,
  VALID_PAGE_FORMATS,
} from "@/types/customization";
import {
  DocumentAnalysisJSON,
  DocumentAnalysisSchema,
  DocumentFinding,
} from "@/types/documentAnalysis";
import { FitCheckSchema } from "@/types/fitCheck";
import { JOB_STATUSES } from "@/types/job";
import { toJobDetails } from "@/types/jobExtraction";
import { MergedProfileFinding, ProfileAuditSchema } from "@/types/profileAudit";
import { ReaderPersona, ReaderPersonaSchema } from "@/types/readerPersona";
import {
  jobDetailsToCompactPositional,
  ContactInfoSchema,
  JobDetailsJSON,
  JobDetailsSchema,
  ResumeJSON,
  ResumeSchema,
} from "@/types/resume";
import { ResumeRulesSchema } from "@/types/resumeRules";

import {
  createDraft,
  Draft,
  DraftField,
  deleteDraft,
  getDraft,
  shouldInline,
  updateDraft,
} from "./draft";
import { FLOW_CATALOG, nextPurposeFor } from "./flows";
import {
  applyGuard,
  guardAlignOps,
  guardDocumentAnalysis,
  guardProfileAudit,
  guardTailoredResume,
} from "./guards";
import {
  defaultJobSearchDeps,
  SearchJobsInput,
  searchJobsTool,
} from "./jobSearch";
import {
  PLACEHOLDERS,
  REDACTED_FIELDS,
  redactResume,
  redactText,
  restoreResume,
  restoreText,
} from "./redact";
import { renderCoverLetterPdf, renderResumePdf } from "./render";

// ── Dependency injection (tests supply fakes; buildServer() supplies these) ─

/** The only file-system surface `export_pdf` touches, so tests don't write real files. */
export interface ExportFs {
  homedir: () => string;
  mkdir: (dir: string) => Promise<void>;
  /** Writes `file` only if nothing is there; false when it already exists. */
  writeNew: (file: string, bytes: Uint8Array) => Promise<boolean>;
}

const defaultFs: ExportFs = {
  homedir,
  mkdir: async (dir) => {
    await mkdir(dir, { recursive: true });
  },
  writeNew: async (file, bytes) => {
    try {
      await writeFile(file, bytes, { flag: "wx" });
      return true;
    } catch (err) {
      if ((err as { code?: string }).code === "EEXIST") return false;
      throw err;
    }
  },
};

export interface McpDeps {
  getJob: typeof getJob;
  getResumeByJobId: typeof getResumeByJobId;
  getCoverLetterByJobId: typeof getCoverLetterByJobId;
  getAllJob: typeof getAllJob;
  getProfileById: typeof getProfileById;
  getAllProfiles: typeof getAllProfiles;
  createJob: typeof dbCreateJob;
  findJobByUrl: typeof dbFindJobByUrl;
  updateResume: typeof dbUpdateResume;
  saveAtsAnalysis: typeof dbSaveAtsAnalysis;
  updateCoverLetter: typeof dbUpdateCoverLetter;
  updateProfile: typeof dbUpdateProfile;
  fetchJobDescription: typeof fetchJobDescriptionFromUrl;
  updateJobStatus: typeof dbUpdateJobStatus;
  updateJobNotes: typeof dbUpdateJobNotes;
  updateJobReaderPersona: typeof dbUpdateJobReaderPersona;
  setJobHidden: typeof dbSetJobHidden;
  deleteJob: typeof dbDeleteJob;
  getResumeSnapshots: typeof dbGetResumeSnapshots;
  restoreResumeSnapshot: typeof dbRestoreResumeSnapshot;
  saveCustomization: typeof dbSaveCustomization;
  createProfile: typeof dbCreateProfile;
  getResumeRules: typeof dbGetResumeRules;
  setResumeRules: typeof dbSetResumeRules;
  renderResumePdf: typeof renderResumePdf;
  renderCoverLetterPdf: typeof renderCoverLetterPdf;
  fs: ExportFs;
  /** What the user handed over in the app's first-run steps, if anything. */
  getSetupState: typeof getSetupState;
  /** AppSetting "mcp.shareContact": false (or missing) hides contact details from the assistant. */
  getShareContact: () => Promise<boolean>;
  /**
   * One row per tool call, for the "What your assistant has read" list and the
   * first-run progress (`doneStages`), which reads the purpose in the name.
   */
  logCall: (tool: string, bytes: number, redacted: boolean) => Promise<void>;
}

const SHARE_CONTACT_KEY = "mcp.shareContact";
const KEEP_CALLS = 500;

async function readShareContact(): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({
    where: { key: SHARE_CONTACT_KEY },
  });
  return row?.value === "true";
}

async function writeCallRow(tool: string, bytes: number, redacted: boolean) {
  await prisma.mcpCall.create({ data: { tool, bytes, redacted } });
  const oldest = await prisma.mcpCall.findFirst({
    orderBy: { id: "desc" },
    skip: KEEP_CALLS,
    select: { id: true },
  });
  if (oldest)
    await prisma.mcpCall.deleteMany({ where: { id: { lte: oldest.id } } });
}

/** The sample is a fictional person: never offer it as somebody's profile. */
async function getRealProfiles() {
  return (await getAllProfiles()).filter(
    (p) => p.label !== SAMPLE_PROFILE_LABEL
  );
}

export const defaultDeps: McpDeps = {
  getJob,
  getResumeByJobId,
  getCoverLetterByJobId,
  getAllJob,
  // Asked for by id, the sample is still served (its own job points at it).
  getProfileById: async (id) => {
    const profileId = id || (await getRealProfiles())[0]?.id;
    return profileId ? getProfileById(profileId) : null;
  },
  getAllProfiles: getRealProfiles,
  createJob: dbCreateJob,
  findJobByUrl: dbFindJobByUrl,
  updateResume: dbUpdateResume,
  saveAtsAnalysis: dbSaveAtsAnalysis,
  updateCoverLetter: dbUpdateCoverLetter,
  updateProfile: dbUpdateProfile,
  fetchJobDescription: fetchJobDescriptionFromUrl,
  updateJobStatus: dbUpdateJobStatus,
  updateJobNotes: dbUpdateJobNotes,
  updateJobReaderPersona: dbUpdateJobReaderPersona,
  setJobHidden: dbSetJobHidden,
  deleteJob: dbDeleteJob,
  getResumeSnapshots: dbGetResumeSnapshots,
  restoreResumeSnapshot: dbRestoreResumeSnapshot,
  saveCustomization: dbSaveCustomization,
  createProfile: dbCreateProfile,
  getResumeRules: dbGetResumeRules,
  setResumeRules: dbSetResumeRules,
  renderResumePdf,
  renderCoverLetterPdf,
  fs: defaultFs,
  getSetupState,
  getShareContact: readShareContact,
  logCall: writeCallRow,
};

// ── Purpose surface (Non-goal: no base-profile-builder purposes, no
// generate_text, no parse_resume — unreachable via any FLOW_CATALOG flow) ──

export const MCP_PURPOSES = [
  "parse_job",
  "analyze_document",
  "analyze_fit",
  "generate_tailored_resume",
  "generate_cover_letter",
  "extract_fields_to_edit",
  "audit_profile",
] as const;

export type McpPurpose = (typeof MCP_PURPOSES)[number];

// `generate_cover_letter`'s template has no `outputSchema` (it returns raw
// HTML via runLLM, not runStructuredLLM/ResumeSchema-style structured
// output) — validated as a non-empty string instead.
const RESULT_SCHEMAS: Record<
  Exclude<McpPurpose, "generate_cover_letter">,
  z.ZodTypeAny
> = {
  // readerPersona is nullable and falls back to null, so a host that doesn't
  // send one (or sends a malformed one) still parses.
  parse_job: ParsedJobSchema,
  analyze_document: DocumentAnalysisSchema,
  analyze_fit: FitCheckSchema,
  generate_tailored_resume: TailorPatchSchema,
  extract_fields_to_edit: EditFieldOutputSchema,
  audit_profile: ProfileAuditSchema,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A host that parsed the job before this server asked for the small extraction shape sends full `JobDetailsJSON`, nested under `job`. */
function isFullJobDetails(result: unknown): boolean {
  return isRecord(result) && "job" in result;
}

function schemaFor(purpose: McpPurpose, result: unknown): z.ZodTypeAny {
  if (purpose === "parse_job" && isFullJobDetails(result)) {
    return JobDetailsSchema;
  }
  return purpose === "generate_cover_letter"
    ? z.string().min(1)
    : RESULT_SCHEMAS[purpose];
}

// The `result` param on `submit`: a JSON object for every purpose except
// generate_cover_letter, which is a raw HTML string (see schemaFor above) —
// so this must accept both shapes. Each union branch keeps an explicit
// "type" in the generated JSON Schema (object | string) rather than falling
// back to z.unknown()'s empty `{}` schema: an untyped schema is ambiguous
// enough that some MCP clients stringify whatever they send, which then
// fails schemaFor(purpose).safeParse with "Expected object, received
// string" for every purpose but generate_cover_letter.
const McpResultSchema = z.union([
  z.record(z.string(), z.unknown()),
  z.string().min(1),
]);

// The native helper rather than the zod-to-json-schema package, whose
// published types target zod/v3's ZodSchema and don't type-check against
// this repo's zod v4 schemas.
function getOutputSchemaJson(purpose: McpPurpose): unknown {
  if (purpose === "generate_cover_letter") return null;
  return z.toJSONSchema(RESULT_SCHEMAS[purpose]);
}

function formatZodError(error: z.ZodError): string[] {
  return error.issues.map(
    (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`
  );
}

/**
 * Some MCP clients JSON-stringify an object-typed tool argument before
 * sending it (observed in practice, not just theoretical — see
 * McpResultSchema's comment above). Because that schema's string branch
 * exists for generate_cover_letter's real string result, a stringified
 * object silently passes the outer MCP arg validation and only fails once
 * schemaFor(purpose) tries to parse it as the wrong purpose's object shape,
 * surfacing as a confusing "Expected object, received string" on every
 * field — including a trivial one-key probe payload. Unwrap it here rather
 * than let that failure mode reach the caller.
 */
function coerceResult(purpose: McpPurpose, result: unknown): unknown {
  if (purpose === "generate_cover_letter" || typeof result !== "string") {
    return result;
  }
  try {
    return JSON.parse(result);
  } catch {
    return result;
  }
}

/**
 * Hosts aren't held to the output schema the way an API's structured output
 * is, and "return only what you change" invites leaving keys out. Read a
 * missing key as "unchanged" instead of making the host resubmit. An object
 * with no patch key at all is left alone, so it still fails validation.
 */
function fillTailorPatch(result: unknown): unknown {
  if (!isRecord(result)) return result;
  if (!Object.keys(TailorPatchSchema.shape).some((key) => key in result)) {
    return result;
  }
  return {
    headline: null,
    summary: null,
    skills: null,
    ...result,
    projects: result.projects ?? [],
    experience: Array.isArray(result.experience)
      ? result.experience.map((entry) =>
          isRecord(entry)
            ? { description: null, achievements: null, ...entry }
            : entry
        )
      : (result.experience ?? []),
    drop: {
      experience: [],
      projects: [],
      certifications: [],
      education: [],
      hobbies: [],
      ...(isRecord(result.drop) ? result.drop : {}),
    },
  };
}

// ── input passthrough (get_prompt/submit's `input`) ─────────────────────────

const McpInputSchema = z.object({
  jobDescription: z.string().optional(),
  userInput: z.string().optional(),
  additionalInstructions: z.string().optional(),
  styleGuide: z.string().optional(),
  profileId: z.number().int().positive().optional(),
  url: z.string().optional(),
  // Persistence choice on parse_job's submit (bookmark flow, no jobId): when
  // true, create a BOOKMARKED job from the parsed details immediately
  // instead of carrying them forward in the draft toward add_job's later
  // steps. Requires input.url.
  bookmark: z.boolean().optional(),
  jobDetails: JobDetailsSchema.optional(),
  // Field name kept as `atsAnalysis` — see draft.ts's Draft.atsAnalysis
  // comment; this now carries a DocumentAnalysisJSON (Deep Analysis) blob.
  atsAnalysis: DocumentAnalysisSchema.nullable().optional(),
  baseProfile: ResumeSchema.optional(),
  resume: ResumeSchema.optional(),
  resumeFull: ResumeSchema.optional(),
  // Back-compat override: a caller can still force-carry a value forward
  // via `input` even though the draft (below) now does this by default.
  tailoredResume: ResumeSchema.optional(),
});

type McpInput = z.infer<typeof McpInputSchema>;

async function safeGetResume(deps: McpDeps, jobId: number | undefined) {
  if (jobId == null) return null;
  try {
    return await deps.getResumeByJobId(jobId);
  } catch {
    return null;
  }
}

type ResumeRow = Awaited<ReturnType<typeof safeGetResume>>;

interface Hydrated {
  context: PromptContext;
  resumeRow: ResumeRow;
}

/** `value` if it should be re-inlined into the prompt, `undefined` if the
 * host's own conversation already has this exact value (see draft.ts). */
function pick<T>(
  draft: Draft | null,
  field: DraftField,
  value: T | null | undefined
): T | null | undefined {
  if (value == null) return value;
  return shouldInline(draft, field, value) ? value : undefined;
}

async function hydrateContext(
  deps: McpDeps,
  purpose: McpPurpose,
  jobId: number | undefined,
  rawInput: unknown,
  draft: Draft | null
): Promise<Hydrated> {
  const input: McpInput = McpInputSchema.parse(rawInput ?? {});
  const job = jobId != null ? await deps.getJob(jobId) : null;
  const resumeRow = await safeGetResume(deps, jobId);

  switch (purpose) {
    case "parse_job":
      return { context: { jobDescription: input.jobDescription }, resumeRow };

    case "analyze_document": {
      // add_job (no resume yet): Deep Analysis the base profile, mirroring
      // the old analyze_ats baseline-scoring behavior — its findings
      // become the `atsAnalysis` guidance context field
      // generate_tailored_resume reads. document_fix (resume already
      // tailored): analyze it directly, with the base profile alongside
      // too so full-mode provenance diffing has ground truth to compare
      // against (mirrors the old proofread_resume's baseProfile lookup).
      const profile = resumeRow
        ? undefined
        : ((await deps.getProfileById(
            input.profileId ?? draft?.profileId ?? job?.profileId ?? null
          )) ?? undefined);
      const resumeFullValue =
        input.resumeFull ?? resumeRow?.contentJson ?? profile ?? null;
      const baseProfileValue = job?.profileId
        ? ((await deps.getProfileById(job.profileId)) ?? undefined)
        : undefined;
      const jobDetailsValue =
        input.jobDetails ?? draft?.jobDetails ?? job?.details ?? null;
      return {
        context: {
          resumeFull: pick(draft, "baseProfile", resumeFullValue),
          jobDetails: pick(draft, "jobDetails", jobDetailsValue),
          readerPersona: jobDetailsValue?.readerPersona,
          baseProfile: input.baseProfile ?? baseProfileValue,
          rendered: await renderedViewFor(deps, resumeRow),
        },
        resumeRow,
      };
    }

    case "generate_tailored_resume": {
      const profileId =
        input.profileId ?? draft?.profileId ?? job?.profileId ?? null;
      const profile = await deps.getProfileById(profileId);
      const baseProfileValue = input.baseProfile ?? profile ?? null;
      const jobDetailsValue =
        input.jobDetails ?? draft?.jobDetails ?? job?.details ?? null;
      const atsAnalysisValue =
        input.atsAnalysis ??
        draft?.atsAnalysis ??
        job?.baseProfileAnalysis ??
        resumeRow?.atsAnalysis ??
        null;
      return {
        context: {
          baseProfile: pick(draft, "baseProfile", baseProfileValue),
          jobDetails: pick(draft, "jobDetails", jobDetailsValue),
          readerPersona: jobDetailsValue?.readerPersona,
          atsAnalysis: pick(draft, "atsAnalysis", atsAnalysisValue),
          rules: await deps.getResumeRules(profileId),
        },
        resumeRow,
      };
    }

    case "generate_cover_letter": {
      const resumeValue =
        input.resume ??
        input.tailoredResume ??
        draft?.tailoredResume ??
        resumeRow?.contentJson ??
        null;
      const jobDetailsValue =
        input.jobDetails ?? draft?.jobDetails ?? job?.details ?? null;
      return {
        context: {
          jobDetails: pick(draft, "jobDetails", jobDetailsValue),
          readerPersona: jobDetailsValue?.readerPersona,
          resume: pick(draft, "tailoredResume", resumeValue),
          additionalInstructions: input.additionalInstructions,
          styleGuide: input.styleGuide,
        },
        resumeRow,
      };
    }

    case "extract_fields_to_edit":
      return { context: { userInput: input.userInput }, resumeRow };

    case "audit_profile": {
      // input.profileId, else the first profile (same default as get_profile).
      const profile = await getAuditProfile(deps, input.profileId);
      return {
        context: {
          resumeFull: profile,
          profileFindings: findingsToPromptLines(auditProfile(profile)),
        },
        resumeRow,
      };
    }

    case "analyze_fit": {
      const jobDetailsValue = input.jobDetails ?? job?.details ?? null;
      return {
        context: {
          resume: input.resume ?? resumeRow?.contentJson ?? null,
          jobDetails: jobDetailsValue,
          readerPersona: jobDetailsValue?.readerPersona,
          rendered: await renderedViewFor(deps, resumeRow),
        },
        resumeRow,
      };
    }
  }
}

const NO_PROFILE =
  "No base profile exists yet. Call get_setup: the user may have left their resume there. Otherwise ask for their resume and save it with create_profile.";

/** The base profile an audit reads (as a `ResumeJSON`, without its label). Throws when there is none. */
async function getAuditProfile(
  deps: McpDeps,
  profileId: number | undefined
): Promise<ResumeJSON> {
  const profile = await deps.getProfileById(profileId ?? null);
  if (!profile) {
    throw new Error(
      profileId == null ? NO_PROFILE : `No profile found with id ${profileId}.`
    );
  }
  return splitProfileLabel(profile).resume;
}

/**
 * What the PDF of the job's resume shows, for the review prompts. Only for a
 * stored resume (there is nothing to render for an add_job base profile), and
 * never blocks: any failure means the prompt goes out without it.
 */
async function renderedViewFor(
  deps: McpDeps,
  resumeRow: ResumeRow
): Promise<RenderedView | undefined> {
  if (!resumeRow) return undefined;
  try {
    const { bytes, pages } = await deps.renderResumePdf(
      resumeRow.contentJson,
      resumeRow.customizations
    );
    if (!realResume.has(resumeRow.contentJson)) {
      return await describeRenderedPdf(bytes);
    }
    // Contact sharing is off: `bytes` came from the real resume (right page
    // count), so its text holds the real date of birth, nationality and so
    // on. Read the text from a second render without them; keep the count.
    const blanked = await deps.renderResumePdf(
      { ...resumeRow.contentJson },
      resumeRow.customizations
    );
    const view = await describeRenderedPdf(blanked.bytes);
    return { ...view, pages, overflows: pages > 1 };
  } catch (err) {
    // stderr, never stdout: stdout is the MCP channel.
    console.error("[mcp] rendered view unavailable:", err);
    return undefined;
  }
}

// ── get_prompt ───────────────────────────────────────────────────────────

export interface GetPromptResult {
  systemPrompt: string;
  userPrompt: string;
  outputSchema: unknown;
  next: PromptPurpose | null;
  // Set by parse_job when it was given a url or text to keep.
  draftId?: string;
  // Posting lines addressed to an AI; they are left out of the prompt.
  warnings?: string[];
}

/** `{ warnings }` when the posting has lines addressed to an AI, else `{}`. */
function postingWarnings(text: string | undefined): { warnings?: string[] } {
  const { flagged } = flagAiAddressedLines(text ?? "");
  return flagged.length > 0 ? { warnings: flagged } : {};
}

async function resolvePrompt(
  deps: McpDeps,
  purpose: McpPurpose,
  jobId: number | undefined,
  input: unknown,
  draft: Draft | null
): Promise<GetPromptResult> {
  const { context, resumeRow } = await hydrateContext(
    deps,
    purpose,
    jobId,
    input,
    draft
  );
  const resolved = PromptSystem.generatePrompt(purpose, context);
  const hasResume =
    jobId != null ? resumeRow !== null : draft?.tailoredResume != null;

  return {
    systemPrompt: resolved.systemPrompt,
    userPrompt: resolved.userPrompt,
    outputSchema: getOutputSchemaJson(purpose),
    next: nextPurposeFor(purpose, { hasResume, firstRun: draft?.firstRun }),
  };
}

export async function getPromptTool(
  deps: McpDeps,
  args: {
    purpose: McpPurpose;
    jobId?: number;
    draftId?: string;
    input?: unknown;
  }
): Promise<GetPromptResult> {
  const { purpose, jobId } = args;
  if (purpose !== "parse_job") {
    const draft = getDraft(args.draftId);
    const { profileId } = McpInputSchema.parse(args.input ?? {});
    if (args.draftId && profileId) updateDraft(args.draftId, { profileId });
    return resolvePrompt(deps, purpose, jobId, args.input, draft);
  }

  // Keep the posting in a draft so it crosses the conversation once: a
  // fetched page appears only in this prompt, pasted text only in the call
  // that brought it here.
  const input = McpInputSchema.parse(args.input ?? {});
  const fetched =
    !input.jobDescription && input.url
      ? await fetchPosting(deps, input.url)
      : undefined;
  const sourceText = input.jobDescription ?? fetched;

  const prompt = await resolvePrompt(
    deps,
    purpose,
    jobId,
    { ...input, jobDescription: fetched },
    null
  );
  if (!sourceText) return prompt;

  const draftId = getDraft(args.draftId) ? args.draftId! : createDraft();
  updateDraft(draftId, {
    sourceText,
    ...(input.url ? { url: input.url } : {}),
    ...(input.profileId ? { profileId: input.profileId } : {}),
  });
  return { ...prompt, draftId, ...postingWarnings(sourceText) };
}

async function fetchPosting(deps: McpDeps, url: string): Promise<string> {
  const fetched = await deps.fetchJobDescription(url);
  if (!fetched.success || !fetched.content) {
    throw new Error(
      `Could not fetch ${url}: ${fetched.error ?? "the page had no text"}. Ask the user to paste the posting and pass it as input.jobDescription.`
    );
  }
  return fetched.content;
}

// ── submit ───────────────────────────────────────────────────────────────

export interface SubmitSuccess {
  ok: true;
  jobId: number | null;
  draftId?: string;
  hint?: string;
  next: PromptPurpose | null;
  nextPrompt?: GetPromptResult;
  // Submitted changes that were not applied.
  guardChanges?: string[];
  // parse_job: posting lines addressed to an AI.
  warnings?: string[];
  // This server's own findings on an existing resume. They replace any
  // submitted finding for the same text; the rest were saved as submitted.
  lintFindings?: DocumentFinding[];
  // Set on the bookmark flow's submit when input.url already matched an
  // existing job — jobId then points at that pre-existing row, not a new one.
  duplicate?: boolean;
  // A job was still created, but an older one has the same URL or company + role.
  duplicateOf?: DuplicateJob;
  // audit_profile: this server's findings first, then the assistant's, and
  // what the guard dropped or turned into a question.
  findings?: MergedProfileFinding[];
  skipped?: string[];
}
export interface DuplicateJob {
  jobId: number;
  status: string;
  createdAt: Date;
}
export interface SubmitFailure {
  ok: false;
  errors: string[];
}
export type SubmitResult = SubmitSuccess | SubmitFailure;

const BUSY_RETRY_ATTEMPTS = 3;

/**
 * Two processes (this server + the Next app / bundled Tauri server) can
 * write to the same SQLite file concurrently. WAL mode (src/mcp/db.ts)
 * handles most of that, but a write can still transiently lose a
 * SQLITE_BUSY race — retry a few times with a short backoff rather than
 * failing the whole submit outright.
 */
async function withBusyRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < BUSY_RETRY_ATTEMPTS; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      const isBusy =
        (err as { code?: string } | null)?.code === "SQLITE_BUSY" ||
        message.includes("SQLITE_BUSY");
      if (!isBusy || attempt === BUSY_RETRY_ATTEMPTS - 1) throw err;
      await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)));
    }
  }
  throw lastError;
}

/**
 * Jobs are only visible in the app's dashboard/bookmarks page when their
 * profileId matches the currently-selected profile there — a job created
 * with no profileId silently disappears from the UI even though it's really
 * in the DB (this bit a real MCP-driven add_job run). Auto-pick when
 * there's exactly one profile (the common case); otherwise the caller must
 * disambiguate via list_profiles rather than us guessing whose job this is.
 * Shared by generate_cover_letter's createJob and the bookmark branch below.
 */
async function resolveProfileId(
  deps: McpDeps,
  explicit: number | undefined
): Promise<{ profileId?: number } | { errors: string[] }> {
  if (explicit != null) return { profileId: explicit };
  const profiles = await deps.getAllProfiles();
  if (profiles.length === 1) return { profileId: profiles[0].id };
  if (profiles.length > 1) {
    return {
      errors: [
        `Multiple profiles exist (${profiles.map((p) => `${p.id}: ${p.label}`).join(", ")}) — call list_profiles and pass the right one as input.profileId, or the job will be created with no profile and won't show up in the app's dashboard.`,
      ],
    };
  }
  return {};
}

/**
 * An existing job with the same URL, else the same company + role
 * (case-insensitive, trimmed). A warning only: the caller still creates the job.
 */
export async function findDuplicateJob(
  deps: McpDeps,
  job: { url?: string; company: string; role: string }
): Promise<DuplicateJob | undefined> {
  const byUrl = job.url ? await deps.findJobByUrl(job.url) : null;
  if (byUrl) {
    return {
      jobId: byUrl.id,
      status: byUrl.status,
      createdAt: byUrl.createdAt,
    };
  }
  const norm = (text: string) => text.trim().toLowerCase();
  const match = (await deps.getAllJob(null)).find(
    (existing) =>
      norm(existing.company.name) === norm(job.company) &&
      norm(existing.role) === norm(job.role)
  );
  return match
    ? { jobId: match.id, status: match.status, createdAt: match.createdAt }
    : undefined;
}

export async function submitTool(
  deps: McpDeps,
  args: {
    purpose: McpPurpose;
    jobId?: number;
    draftId?: string;
    result: unknown;
    input?: unknown;
  }
): Promise<SubmitResult> {
  const { purpose, jobId } = args;
  const coerced = coerceResult(purpose, args.result);
  const result =
    purpose === "generate_tailored_resume" ? fillTailorPatch(coerced) : coerced;

  // A string surviving coerceResult for a non-string purpose means it
  // looked like a string to begin with but wasn't valid JSON — most likely
  // truncated or corrupted in transit (a large/unescaped payload hitting a
  // transport size limit), not a legitimate string result. Surface that
  // directly instead of the confusing generic "Expected object, received
  // string" schemaFor(purpose) would otherwise produce.
  if (purpose !== "generate_cover_letter" && typeof result === "string") {
    return {
      ok: false,
      errors: [
        `result must be a JSON object for purpose "${purpose}", but arrived as a string that isn't valid JSON either — this usually means the payload was truncated or malformed in transit (check for an oversized or unescaped result). Received ${result.length} character(s), starting with: ${JSON.stringify(result.slice(0, 80))}`,
      ],
    };
  }

  const parsed = schemaFor(purpose, result).safeParse(result);
  if (!parsed.success) {
    return { ok: false, errors: formatZodError(parsed.error) };
  }

  const input = McpInputSchema.parse(args.input ?? {});

  // The audit belongs to a profile, not a job or a draft, and writes nothing:
  // accepted changes go through preview_profile_edit / apply_profile_edit.
  if (purpose === "audit_profile") {
    try {
      const profile = await getAuditProfile(deps, input.profileId);
      const { findings, skipped } = guardProfileAudit(profile, parsed.data);
      return {
        ok: true,
        jobId: null,
        next: null,
        findings,
        skipped,
        hint: "The questions are for the user: go through them one at a time. Nothing is saved yet. Show accepted changes with preview_profile_edit, then save them with apply_profile_edit once the user agrees.",
      };
    } catch (err) {
      return { ok: false, errors: [errorMessage(err)] };
    }
  }

  const hasResumeBefore = (await safeGetResume(deps, jobId)) !== null;
  const next = () =>
    nextPurposeFor(purpose, {
      hasResume: hasResumeBefore,
      firstRun: draft?.firstRun,
    });

  // No jobId yet: this submit belongs to the stateless add_job draft phase.
  // Mint a draft on first use so the caller doesn't have to carry every
  // field forward as `input` itself.
  let draftId = args.draftId;
  if (jobId == null) {
    if (draftId == null) {
      draftId = createDraft();
    } else if (getDraft(draftId) == null) {
      // A draftId was supplied but doesn't resolve to anything — expired
      // (2h idle sweep), mistyped, or from a different/completed flow.
      // Silently treating this as "no draft" would drop whatever the
      // caller thinks it already carried forward (jobDetails, atsAnalysis,
      // the tailored resume) with no signal until a much later, more
      // confusing failure — fail loudly and specifically instead.
      return {
        ok: false,
        errors: [
          `draftId "${draftId}" was not found — it may have expired (drafts are cleared after 2h idle) or been mistyped. Start the add_job flow over with get_prompt({ purpose: "parse_job" }) and reuse the NEW draftId that submit returns from then on, or pass input.jobDetails/input.atsAnalysis/input.tailoredResume explicitly instead of relying on a draft.`,
        ],
      };
    }
  }
  // Remember the profile so every later prompt in this flow shows the same one.
  if (jobId == null && draftId && input.profileId) {
    updateDraft(draftId, { profileId: input.profileId });
  }
  const draft = jobId == null ? getDraft(draftId) : null;

  const parsedJobDetails = async (): Promise<JobDetailsJSON> => {
    if (isFullJobDetails(result)) return parsed.data as JobDetailsJSON;
    const sourceText =
      draft?.sourceText ??
      input.jobDescription ??
      (input.url ? await fetchPosting(deps, input.url) : undefined);
    if (!sourceText) {
      throw new Error(
        "The posting text isn't available to save with this job. Pass the draftId that get_prompt returned for parse_job, or input.url, or input.jobDescription with the full posting text."
      );
    }
    const extraction = parsed.data as z.infer<typeof ParsedJobSchema>;
    return {
      ...toJobDetails(extraction, sourceText),
      readerPersona: extraction.readerPersona,
    };
  };

  const withNextPrompt = async (
    base: Omit<SubmitSuccess, "nextPrompt">
  ): Promise<SubmitSuccess> => {
    // draftId is never carried automatically across calls — a host that
    // drops it silently starts a brand-new, empty draft on the next call
    // and loses everything gathered so far (only surfacing as a confusing
    // failure at the flow's last step). Repeat the reminder on every
    // draft-phase response rather than relying on the host recalling the
    // tool description from earlier in the conversation.
    const withHint: SubmitSuccess = base.draftId
      ? {
          ...base,
          hint: `Pass draftId: "${base.draftId}" on your NEXT get_prompt/submit call to continue this add_job flow — it is not carried automatically.`,
        }
      : (base as SubmitSuccess);
    if (!withHint.next) return withHint;
    const nextPrompt = await resolvePrompt(
      deps,
      withHint.next as McpPurpose,
      withHint.jobId ?? undefined,
      undefined,
      withHint.jobId == null ? getDraft(draftId) : null
    );
    return { ...withHint, nextPrompt };
  };

  /** The one write that ends the add_job draft. */
  const createNewJob = async (
    tailoredResume: unknown,
    coverLetterText?: string
  ): Promise<SubmitResult> => {
    const jobDetails = input.jobDetails ?? draft?.jobDetails;
    if (!jobDetails || !tailoredResume) {
      return {
        ok: false,
        errors: [
          "Creating a new job requires jobDetails (from parse_job) and a tailoredResume (from generate_tailored_resume). These are only carried forward if you passed the SAME draftId (returned by parse_job's submit) on every call since — draftId is not tracked automatically across calls, you must pass it yourself each time. If you didn't, or the draft expired, pass input.jobDetails/input.tailoredResume explicitly instead.",
        ],
      };
    }

    const resolvedProfile = await resolveProfileId(
      deps,
      input.profileId ?? draft?.profileId
    );
    if ("errors" in resolvedProfile) {
      return { ok: false, errors: resolvedProfile.errors };
    }

    const newJobUrl = input.url ?? draft?.url;
    const duplicateOf = await findDuplicateJob(deps, {
      url: newJobUrl,
      company: (jobDetails as JobDetailsJSON).company.company_name,
      role: (jobDetails as JobDetailsJSON).job.job_title,
    }).catch(() => undefined);
    const created = await withBusyRetry(() =>
      deps.createJob({
        jobDetails: jobDetails as JobDetailsJSON,
        tailoredResume: tailoredResume as ResumeJSON,
        coverLetterText,
        atsAnalysis: input.atsAnalysis ?? draft?.atsAnalysis ?? undefined,
        url: newJobUrl,
        profileId: resolvedProfile.profileId,
      })
    );
    if (draftId) deleteDraft(draftId);
    return withNextPrompt({
      ok: true,
      jobId: created.jobId,
      next: null,
      ...(duplicateOf ? { duplicateOf } : {}),
    });
  };

  try {
    switch (purpose) {
      case "parse_job": {
        // Bookmark flow: persist immediately as a BOOKMARKED job and stop —
        // no add_job chain, no draft to carry forward. See flows.ts's
        // "bookmark" entry.
        if (input.bookmark) {
          const url = input.url ?? draft?.url;
          if (!url) {
            return {
              ok: false,
              errors: [
                "input.bookmark requires input.url — the posting URL being saved.",
              ],
            };
          }

          const existing = await deps.findJobByUrl(url);
          if (existing) {
            if (draftId) deleteDraft(draftId);
            return {
              ok: true,
              jobId: existing.id,
              duplicate: true,
              next: null,
            };
          }

          const resolvedProfile = await resolveProfileId(
            deps,
            input.profileId ?? draft?.profileId
          );
          if ("errors" in resolvedProfile) {
            return { ok: false, errors: resolvedProfile.errors };
          }

          const jobDetails = await parsedJobDetails();
          // The URL is already known to be new, so only company + role can match.
          const duplicateOf = await findDuplicateJob(deps, {
            company: jobDetails.company.company_name,
            role: jobDetails.job.job_title,
          }).catch(() => undefined);
          const created = await withBusyRetry(() =>
            deps.createJob({
              jobDetails,
              url,
              profileId: resolvedProfile.profileId,
              status: "BOOKMARKED",
            })
          );
          if (draftId) deleteDraft(draftId);
          return {
            ok: true,
            jobId: created.jobId,
            next: null,
            ...(duplicateOf ? { duplicateOf } : {}),
            ...postingWarnings(jobDetails.raw_description),
          };
        }

        // No standalone write for jobDetails alone — see generate_cover_letter
        // below for where a brand-new job is actually created. The draft
        // carries this validated JobDetailsJSON forward automatically.
        const jobDetails = await parsedJobDetails();
        if (draftId)
          updateDraft(draftId, {
            jobDetails,
            ...(input.url ? { url: input.url } : {}),
          });
        return withNextPrompt({
          ok: true,
          jobId: null,
          draftId,
          next: next(),
          ...postingWarnings(jobDetails.raw_description),
        });
      }

      case "analyze_document": {
        if (jobId != null && hasResumeBefore) {
          // document_fix flow: the resume being analyzed already exists —
          // guard it (re-stamp every submitted finding to source: "llm",
          // merge in this server's own lintResume() findings as the only
          // "lint"-sourced ones, see guards.ts) before persisting. Only the
          // lint findings go back: the caller wrote the others.
          const resumeRow = await deps.getResumeByJobId(jobId);
          const guardedResult = guardDocumentAnalysis(
            resumeRow.contentJson,
            parsed.data as DocumentAnalysisJSON,
            input.jobDetails ?? null,
            await renderedViewFor(deps, resumeRow)
          );
          await withBusyRetry(() => deps.saveAtsAnalysis(jobId, guardedResult));
          return withNextPrompt({
            ok: true,
            jobId,
            next: nextPurposeFor(purpose, { hasResume: true }),
            lintFindings: guardedResult.findings.filter(
              (finding) => finding.source === "lint"
            ),
          });
        }
        // add_job phase: no resume exists yet to attach this analysis to
        // (job.baseProfileAnalysis is only settable via createJob's own
        // atsAnalysis param at creation time) or to lint against — just
        // re-stamp every submitted finding to source: "llm" (the same
        // security property as the branch above, minus the lint merge,
        // since there's no persisted resume to lint here yet) and let the
        // draft carry this forward to the final generate_cover_letter
        // submit, which performs the real createJob.
        const restamped: DocumentAnalysisJSON = {
          ...(parsed.data as DocumentAnalysisJSON),
          findings: (parsed.data as DocumentAnalysisJSON).findings.map(
            (finding) => ({ ...finding, source: "llm" as const })
          ),
        };
        if (draftId) updateDraft(draftId, { atsAnalysis: restamped });
        return withNextPrompt({ ok: true, jobId: null, draftId, next: next() });
      }

      case "generate_tailored_resume": {
        const profileId =
          input.profileId ??
          draft?.profileId ??
          (jobId != null && !input.baseProfile
            ? (await deps.getJob(jobId)).profileId
            : null) ??
          null;
        const baseProfile =
          input.baseProfile ?? (await deps.getProfileById(profileId));
        if (!baseProfile) {
          return {
            ok: false,
            errors: [
              "No base profile available to guard against — supply input.baseProfile, input.profileId, or make sure a profile exists.",
            ],
          };
        }

        // The patch addresses entries by index, so it only means something
        // against the exact profile the prompt showed.
        const shown = draft?.lastSent.baseProfile;
        if (shown && shown !== JSON.stringify(baseProfile)) {
          return {
            ok: false,
            errors: [
              "These changes were written against a different version of the base profile than the one selected now, so their indices may point at the wrong entries. Call get_prompt for generate_tailored_resume again with this draftId (and the same input.profileId), then submit changes against the profile it returns.",
            ],
          };
        }

        const rules = await deps.getResumeRules(profileId);
        const guarded = applyGuard(() =>
          guardTailoredResume(baseProfile, parsed.data as TailorPatch, rules)
        );
        if (!guarded.ok) return { ok: false, errors: [guarded.error] };

        const { resume: tailoredResume, skipped } = guarded.value;
        const guardChanges =
          skipped.length > 0
            ? skipped.map((change) => `not applied: ${change}`)
            : undefined;

        if (jobId != null) {
          const resumeRow = await deps.getResumeByJobId(jobId);
          await withBusyRetry(() =>
            deps.updateResume(
              jobId,
              tailoredResume,
              resumeRow.customizations,
              "MCP tailor"
            )
          );
          return withNextPrompt({
            ok: true,
            jobId,
            next: nextPurposeFor(purpose, { hasResume: true }),
            guardChanges,
          });
        }

        // No job yet: nothing is persisted here. src/app/job/new/page.tsx
        // only ever calls createJob once, at the very end, bundling
        // jobDetails + tailoredResume + atsAnalysis + coverLetterText
        // together — the extracted DB layer (src/lib/db/job.ts) mirrors
        // that shape (createJob) but has no "attach a resume to an
        // already-created, resume-less job" primitive, so a brand-new job
        // can't be split across this write and generate_cover_letter's.
        // The draft carries this guarded resume forward to the final
        // submit, which performs the actual createJob call.
        if (draftId) updateDraft(draftId, { tailoredResume });
        // First run: this is the last step, so the job is created here.
        if (draft?.firstRun) {
          const created = await createNewJob(tailoredResume);
          return created.ok
            ? { ...created, guardChanges, hint: FIRST_RUN_CLOSING }
            : created;
        }
        return withNextPrompt({
          ok: true,
          jobId: null,
          draftId,
          next: next(),
          guardChanges,
        });
      }

      case "generate_cover_letter": {
        const text = parsed.data as string;

        if (jobId != null) {
          const coverLetterRow = await deps
            .getCoverLetterByJobId(jobId)
            .catch(() => null);
          if (!coverLetterRow) {
            return {
              ok: false,
              errors: [
                "No cover letter exists yet for this job — generate_cover_letter can only update one that already exists (e.g. created by add_job's own final step).",
              ],
            };
          }
          await withBusyRetry(() =>
            deps.updateCoverLetter(jobId, text, coverLetterRow.customizations)
          );
          return withNextPrompt({
            ok: true,
            jobId,
            next: nextPurposeFor(purpose, { hasResume: true }),
          });
        }

        return createNewJob(
          input.tailoredResume ?? draft?.tailoredResume,
          text
        );
      }

      case "extract_fields_to_edit":
      case "analyze_fit":
        // Validate-only — the caller applies the result itself via
        // apply_resume_ops (edit ops), never a direct DB write here. Fit Check has
        // no apply path at all (its Gap schema carries no resume_fix, see
        // src/types/fitCheck.ts — that's the point, a fit judgment isn't a
        // document edit) and, unlike analyze_document/ATSAnalysis, this
        // server has no FitCheck-table write path yet either — nothing in
        // src/lib/db/job.ts saves a FitCheckJSON blob as of this cluster.
        return withNextPrompt({ ok: true, jobId: jobId ?? null, next: next() });
    }
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }
}

// ── apply_resume_ops ─────────────────────────────────────────────────────

const ResumeOpSchema = z.union([
  z.object({ op: z.literal("replace"), path: z.string(), value: z.unknown() }),
  z.object({ op: z.literal("add"), path: z.string(), value: z.unknown() }),
  z.object({ op: z.literal("remove"), path: z.string() }),
]);

export async function applyResumeOpsTool(
  deps: McpDeps,
  args: { jobId: number; ops: ResumeOp[] }
) {
  const resumeRow = await deps.getResumeByJobId(args.jobId);
  const { resume, applied, rejected } = applyResumeOps(
    resumeRow.contentJson,
    args.ops
  );

  if (applied.length > 0) {
    await withBusyRetry(() =>
      deps.updateResume(
        args.jobId,
        resume,
        resumeRow.customizations,
        "MCP edit"
      )
    );
  }

  return { applied: applied.map(({ path }) => path), rejected };
}

// ── align_resume_terms ──────────────────────────────────────────────────
//
// A TOOL, not a get_prompt/submit purpose — the calling model already has
// the Deep Analysis findings and the resume path lines from an earlier
// analyze_document call, so re-prompting it to re-derive ops would be a
// wasted round trip. Arguments are AtsFixMappingSchema's ops (imported, not
// redefined) unchanged from the old fix_ats_issues purpose's output shape.
//
// Guarded by guardAlignOps's additive-only rule (see guards.ts) — this is
// the ONE MCP write path allowed to auto-apply a suggested term swap
// without a human reviewing it first, and the guard is the entire reason
// that's safe: apply_resume_ops has no equivalent content check at all, by
// design, since it's the general-purpose editor.

export interface AlignResumeTermsResult {
  ok: true;
  applied: string[];
  rejected: { op: ResumeOp; reason: string }[];
}
export interface AlignResumeTermsError {
  ok: false;
  error: string;
}

export async function alignResumeTermsTool(
  deps: McpDeps,
  args: { jobId: number; ops: AtsFixMapping["ops"] }
): Promise<AlignResumeTermsResult | AlignResumeTermsError> {
  const resumeRow = await deps.getResumeByJobId(args.jobId);

  const guarded = applyGuard(() =>
    guardAlignOps(resumeRow.contentJson, { ops: args.ops })
  );
  if (!guarded.ok) return { ok: false, error: guarded.error };

  const { resume, applied, rejected } = applyResumeOps(
    resumeRow.contentJson,
    guarded.value
  );

  if (applied.length > 0) {
    await withBusyRetry(() =>
      deps.updateResume(
        args.jobId,
        resume,
        resumeRow.customizations,
        "MCP align terms"
      )
    );
  }

  return { ok: true, applied: applied.map(({ path }) => path), rejected };
}

// ── get_profile / preview_profile_edit / apply_profile_edit ────────────────
//
// MCP-only — the app already has its own profile-editing UI (`/profile`
// page); only an external MCP host needs a tool-driven path to the base
// profile.
//
// Reuses the same deterministic `applyResumeOps()` resume mutator the
// resume-editing flow uses (a `Profile` row's content is a `ResumeJSON` too
// — see `profileDataToResumeJson`/`resumeJsonToProfileData` in
// `src/actions/profile.ts`) instead of inventing a parallel ops format.
// Mirrors the propose-then-confirm shape of `submit`/`apply_resume_ops`:
// `preview_profile_edit` never writes, `apply_profile_edit` is the only tool
// that does, and it refuses to write at all unless the caller passes
// `confirm: true` on that same call — no tool call can both compute and
// silently persist an edit.

const PROFILE_BACKUP_WARNING =
  'This permanently overwrites the base profile in the local database and cannot be undone from here. Before calling apply_profile_edit, tell the user to take a full-database backup first: this app\'s Settings page → "Backup & Restore" → export (JSON). Do not proceed with the write until the user has confirmed they have a backup or are OK proceeding without one.';

/** `getProfileById`'s ResumeJSON return carries a non-schema `label` field —
 * strip it before handing the value to `applyResumeOps` (which re-validates
 * against `ResumeSchema` and would otherwise reject every op, since the
 * unrecognized `label` key makes the parsed/patched documents diverge). */
function splitProfileLabel(profile: ResumeJSON & { label: string }): {
  label: string;
  resume: ResumeJSON;
} {
  const { label, ...resume } = profile;
  return { label, resume: resume as ResumeJSON };
}

export async function getProfileTool(
  deps: McpDeps,
  args: { profileId?: number } = {}
) {
  let profileId = args.profileId;
  if (profileId == null) {
    const profiles = await deps.getAllProfiles();
    if (profiles.length === 0) {
      return {
        ok: false as const,
        error: NO_PROFILE,
      };
    }
    profileId = profiles[0].id;
  }

  const profile = await deps.getProfileById(profileId);
  if (!profile) {
    return {
      ok: false as const,
      error: `No profile found with id ${profileId}.`,
    };
  }

  const { label, resume } = splitProfileLabel(profile);
  return {
    ok: true as const,
    profileId,
    label,
    // Every field except the photo, untruncated: an edit has to start from
    // the real text.
    pathLines: resumePathLines(resume, { maxLeafLen: Infinity }),
    hasPhoto: Boolean(resume.header.photoDataUrl),
  };
}

interface ProfileEditPreview {
  ok: true;
  profileId: number;
  label: string;
  // One entry per op that would apply; null means "nothing there".
  changes: { path: string; before: unknown; after: unknown }[];
  rejected: { op: ResumeOp; reason: string }[];
}
interface ProfileEditError {
  ok: false;
  error: string;
}

export async function previewProfileEditTool(
  deps: McpDeps,
  args: { profileId: number; ops: ResumeOp[] }
): Promise<ProfileEditPreview | ProfileEditError> {
  const profile = await deps.getProfileById(args.profileId);
  if (!profile) {
    return { ok: false, error: `No profile found with id ${args.profileId}.` };
  }

  const { label, resume } = splitProfileLabel(profile);

  // One op at a time, so "before" is right even after an earlier op in the
  // same call shifted the indices.
  const changes: ProfileEditPreview["changes"] = [];
  const rejected: ProfileEditPreview["rejected"] = [];
  let current = resume;
  for (const op of args.ops) {
    const result = applyResumeOps(current, [op]);
    rejected.push(...result.rejected);
    if (result.applied.length === 0) continue;
    // "add" inserts into a list but overwrites an existing field.
    const parent = getValueByPointer(
      current,
      op.path.slice(0, op.path.lastIndexOf("/"))
    );
    const inserts = op.op === "add" && Array.isArray(parent);
    changes.push({
      path: op.path,
      before: inserts ? null : (getValueByPointer(current, op.path) ?? null),
      after: op.op === "remove" ? null : op.value,
    });
    current = result.resume;
  }

  return { ok: true, profileId: args.profileId, label, changes, rejected };
}

interface ProfileEditResult {
  ok: true;
  profileId: number;
  applied: string[];
  rejected: { op: ResumeOp; reason: string }[];
  persisted: boolean;
}

export async function applyProfileEditTool(
  deps: McpDeps,
  args: { profileId: number; ops: ResumeOp[]; confirm: boolean }
): Promise<ProfileEditResult | ProfileEditError> {
  if (!args.confirm) {
    return {
      ok: false,
      error: `Not applied — pass confirm: true on this same call to actually write these changes (call preview_profile_edit first and show the user the diff). ${PROFILE_BACKUP_WARNING}`,
    };
  }

  const profile = await deps.getProfileById(args.profileId);
  if (!profile) {
    return { ok: false, error: `No profile found with id ${args.profileId}.` };
  }

  const { label, resume: before } = splitProfileLabel(profile);
  const { resume: after, applied, rejected } = applyResumeOps(before, args.ops);

  if (applied.length > 0) {
    await withBusyRetry(() => deps.updateProfile(args.profileId, after, label));
  }

  return {
    ok: true,
    profileId: args.profileId,
    applied: applied.map(({ path }) => path),
    rejected,
    persisted: applied.length > 0,
  };
}

// ── list_profiles / list_jobs / get_job_state ───────────────────────────

/**
 * Lets the caller discover which profile id to pass as `input.profileId`
 * before creating a job — required whenever more than one profile exists
 * (see the guard in submitTool's generate_cover_letter branch).
 */
export async function listProfilesTool(deps: McpDeps) {
  const profiles = await deps.getAllProfiles();
  return profiles.map((p) => ({ profileId: p.id, label: p.label }));
}

const DEFAULT_JOB_LIMIT = 25;

/** Newest first. `total` counts every match, so a host can tell when the list was cut. */
export async function listJobsTool(
  deps: McpDeps,
  args: {
    profileId?: number;
    query?: string;
    limit?: number;
    status?: string;
    includeBookmarks?: boolean;
  } = {}
) {
  const query = args.query?.trim().toLowerCase();
  // Rows created before the default became "DRAFT" still carry "Draft".
  const status = args.status?.trim().toUpperCase();
  const all = await deps.getAllJob(args.profileId ?? null);
  // Bookmarks are jobs with status BOOKMARKED: left out unless asked for.
  const matches = all.filter((job) => {
    const jobStatus = job.status.toUpperCase();
    if (status && jobStatus !== status) return false;
    if (!status && !args.includeBookmarks && jobStatus === "BOOKMARKED") {
      return false;
    }
    return (
      !query || `${job.role} ${job.company.name}`.toLowerCase().includes(query)
    );
  });
  return {
    total: matches.length,
    jobs: matches.slice(0, args.limit ?? DEFAULT_JOB_LIMIT).map((job) => ({
      id: job.id,
      jobId: job.id,
      company: job.company.name,
      role: job.role,
      status: job.status,
      url: job.url,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      hidden: job.hiddenAt != null,
      hasResume: job.resumeId != null,
      hasCoverLetter: job.coverLetterId != null,
    })),
  };
}

export async function fetchUrlTool(args: { url: string }) {
  const result = await fetchJobDescriptionFromUrl(args.url);
  if (!result.success) return { ok: false, error: result.error };
  const { clean, flagged } = flagAiAddressedLines(result.content ?? "");
  return {
    ok: true,
    content: clean,
    ...(flagged.length > 0 ? { warnings: flagged } : {}),
  };
}

const TEXT_PREVIEW_LEN = 160;

function clip(text: string, full: boolean | undefined): string {
  return full || text.length <= TEXT_PREVIEW_LEN
    ? text
    : `${text.slice(0, TEXT_PREVIEW_LEN)}…`;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Page count of the resume as the PDF would render it; null plus the reason when it can't be rendered. */
async function pageFitFor(
  deps: McpDeps,
  resume: ResumeJSON,
  customization: SanitizedCustomization
): Promise<{
  pageFit: {
    pages: number;
    fitsOnePage: boolean;
    fontFallback: boolean;
  } | null;
  pageFitError?: string;
}> {
  try {
    const { pages, fontFallback } = await deps.renderResumePdf(
      resume,
      customization
    );
    return { pageFit: { pages, fitsOnePage: pages === 1, fontFallback } };
  } catch (err) {
    return { pageFit: null, pageFitError: errorMessage(err) };
  }
}

export async function getJobTool(
  deps: McpDeps,
  args: { jobId: number; full?: boolean }
) {
  const job = await deps.getJob(args.jobId);
  const resumeRow = await safeGetResume(deps, args.jobId);
  const coverLetter = await deps
    .getCoverLetterByJobId(args.jobId)
    .catch(() => null);
  const fitCheck = resumeRow?.fitCheck;
  const atsAnalysis = resumeRow?.atsAnalysis;

  return {
    jobId: job.id,
    role: job.role,
    status: job.status,
    company: job.company.name,
    url: job.url,
    notes: job.notes,
    jobDetails: job.details ? jobDetailsToCompactPositional(job.details) : null,
    // Who reads the application, from the posting; null for jobs saved before
    // this existed or when the posting didn't show it.
    readerPersona: job.details?.readerPersona ?? null,
    resume: resumeRow
      ? {
          pathLines: resumePathLines(
            resumeRow.contentJson,
            args.full ? { maxLeafLen: Infinity } : undefined
          ),
          atsAnalysis,
        }
      : null,
    // A letter row is created on first read, so "has one" means it has text.
    hasCoverLetter: (coverLetter?.contentText.trim().length ?? 0) > 0,
    fitCheck: fitCheck
      ? {
          fitLevel: fitCheck.fit_level,
          firstImpression: clip(fitCheck.first_impression, args.full),
        }
      : null,
    deepAnalysis: atsAnalysis
      ? {
          summary: clip(atsAnalysis.summary, args.full),
          findings: atsAnalysis.findings.length,
        }
      : null,
    ...(resumeRow
      ? await pageFitFor(deps, resumeRow.contentJson, resumeRow.customizations)
      : { pageFit: null }),
  };
}

/** Same handler under the old name: installed plugins still call get_job_state. */
export const getJobStateTool = getJobTool;

// ── cover letter ─────────────────────────────────────────────────────────

function customizationSummary(c: SanitizedCustomization) {
  return {
    template: c.template,
    coverLetterTemplate: resolveCoverLetterTemplate(c),
    fontFamily: c.fontFamily,
    fontSize: c.fontSize,
    pageFormat: c.pageFormat,
  };
}

export async function getCoverLetterTool(
  deps: McpDeps,
  args: { jobId: number }
) {
  const row = await deps.getCoverLetterByJobId(args.jobId).catch(() => null);
  if (!row) {
    return { error: `No job found with id ${args.jobId}. Call list_jobs.` };
  }
  // PDFs are rendered with the resume's saved look, so report that one.
  const resumeRow = await safeGetResume(deps, args.jobId);
  return {
    exists: row.contentText.trim().length > 0,
    content: row.contentText,
    updatedAt: row.updatedAt,
    customization: customizationSummary(
      resumeRow?.customizations ?? row.customizations
    ),
  };
}

export async function setCoverLetterTool(
  deps: McpDeps,
  args: {
    jobId: number;
    content: string;
    baseUpdatedAt?: string;
    overwrite?: boolean;
  }
) {
  if (!args.content.trim()) {
    return { error: "content is empty. Pass the full cover letter text." };
  }
  const row = await deps.getCoverLetterByJobId(args.jobId).catch(() => null);
  if (!row) {
    return { error: `No job found with id ${args.jobId}. Call list_jobs.` };
  }

  const hasContent = row.contentText.trim().length > 0;
  const isCurrent =
    args.baseUpdatedAt != null &&
    new Date(args.baseUpdatedAt).getTime() === row.updatedAt.getTime();
  if (hasContent && !args.overwrite && !isCurrent) {
    return {
      error:
        "This job already has a cover letter and baseUpdatedAt is missing or out of date, so it was not replaced. Call get_cover_letter, pass its updatedAt as baseUpdatedAt, or pass overwrite: true if the user wants it replaced.",
    };
  }

  await withBusyRetry(() =>
    deps.updateCoverLetter(args.jobId, args.content, row.customizations)
  );
  const saved = await deps.getCoverLetterByJobId(args.jobId);
  // Findings never block the save.
  return {
    ok: true,
    updatedAt: saved.updatedAt,
    lint: lintCoverLetter(args.content),
  };
}

// ── export_pdf ───────────────────────────────────────────────────────────

function pdfBaseName(company: string, role: string, document: string): string {
  const clean = (text: string) =>
    text
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);
  return [clean(company), clean(role), document].filter(Boolean).join("-");
}

export async function exportPdfTool(
  deps: McpDeps,
  args: {
    jobId: number;
    document: "resume" | "cover_letter";
    directory?: string;
  }
) {
  const home = deps.fs.homedir();
  const directory =
    args.directory ??
    process.env.UDAAN_EXPORT_DIR ??
    path.join(home, "Downloads", "Udaan");
  const relative = path.relative(home, path.resolve(directory));
  if (
    !path.isAbsolute(directory) ||
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    return {
      error: `directory must be an absolute path inside the user's home folder (${home}). Omit it to use the default, ${path.join(home, "Downloads", "Udaan")}.`,
    };
  }

  const job = await deps.getJob(args.jobId).catch(() => null);
  if (!job) {
    return { error: `No job found with id ${args.jobId}. Call list_jobs.` };
  }
  const resumeRow = await safeGetResume(deps, args.jobId);
  if (!resumeRow) {
    return {
      error:
        "This job has no resume yet, so there is nothing to export. Tailor one first (the add_job or edit flow).",
    };
  }

  let rendered;
  try {
    if (args.document === "resume") {
      rendered = await deps.renderResumePdf(
        resumeRow.contentJson,
        resumeRow.customizations
      );
    } else {
      const letter = await deps
        .getCoverLetterByJobId(args.jobId)
        .catch(() => null);
      if (!letter || !letter.contentText.trim()) {
        return {
          error:
            "This job has no cover letter yet. Write one with set_cover_letter first.",
        };
      }
      rendered = await deps.renderCoverLetterPdf(
        letter.contentText,
        resumeRow.contentJson,
        resumeRow.customizations,
        job.details
      );
    }
  } catch (err) {
    return { error: `Could not render the PDF: ${errorMessage(err)}` };
  }

  const base = pdfBaseName(
    job.company.name,
    job.role,
    args.document === "resume" ? "resume" : "cover-letter"
  );
  await deps.fs.mkdir(directory);
  // Never overwrite: -2, -3 … until a name is free.
  for (let n = 1; n <= 1000; n++) {
    const file = path.join(
      path.resolve(directory),
      `${base}${n === 1 ? "" : `-${n}`}.pdf`
    );
    if (await deps.fs.writeNew(file, rendered.bytes)) {
      return {
        path: file,
        pages: rendered.pages,
        fontFallback: rendered.fontFallback,
      };
    }
  }
  return {
    error: `Could not find a free file name for ${base}.pdf in ${directory}. Pick another directory.`,
  };
}

// ── versions ─────────────────────────────────────────────────────────────

export async function listVersionsTool(deps: McpDeps, args: { jobId: number }) {
  try {
    const snapshots = await deps.getResumeSnapshots(args.jobId);
    return {
      versions: snapshots.map((s) => ({
        snapshotId: s.id,
        label: s.label,
        createdAt: s.createdAt,
      })),
    };
  } catch (err) {
    return {
      error: `Could not list versions for job ${args.jobId}: ${errorMessage(err)}. Check the id with list_jobs.`,
    };
  }
}

export async function restoreVersionTool(
  deps: McpDeps,
  args: { jobId: number; snapshotId: number }
) {
  try {
    await withBusyRetry(() =>
      deps.restoreResumeSnapshot(args.jobId, args.snapshotId)
    );
    return { ok: true, restoredSnapshotId: args.snapshotId };
  } catch (err) {
    return {
      error: `Could not restore snapshot ${args.snapshotId}: ${errorMessage(err)}. Get valid snapshotIds for this job from list_versions.`,
    };
  }
}

// ── update_job ───────────────────────────────────────────────────────────

export async function updateJobTool(
  deps: McpDeps,
  args: {
    jobId: number;
    status?: string;
    notes?: string;
    hidden?: boolean;
    // A full persona replaces the guess; null clears it; omitted leaves it.
    readerPersona?: ReaderPersona | null;
    delete?: boolean;
    confirm?: boolean;
  }
) {
  const job = await deps.getJob(args.jobId).catch(() => null);
  if (!job) {
    return { error: `No job found with id ${args.jobId}. Call list_jobs.` };
  }
  const otherChange =
    args.status !== undefined ||
    args.notes !== undefined ||
    args.hidden !== undefined ||
    args.readerPersona !== undefined;

  if (args.delete) {
    if (otherChange) {
      return {
        error:
          "delete cannot be combined with status, notes, hidden or readerPersona. Make those changes in a separate call.",
      };
    }
    if (!args.confirm) {
      const [resumeRow, letter] = await Promise.all([
        safeGetResume(deps, args.jobId),
        deps.getCoverLetterByJobId(args.jobId).catch(() => null),
      ]);
      return {
        error:
          "Not deleted. Deleting a job also deletes its resume and cover letter and cannot be undone. Show the user what will be deleted, and only after they agree call again with delete: true and confirm: true.",
        wouldDelete: {
          jobId: job.id,
          company: job.company.name,
          role: job.role,
          status: job.status,
          hasResume: resumeRow !== null,
          hasCoverLetter: (letter?.contentText.trim().length ?? 0) > 0,
        },
      };
    }
    await withBusyRetry(() => deps.deleteJob(args.jobId));
    return { ok: true, deleted: args.jobId };
  }

  if (!otherChange) {
    return {
      error:
        "Nothing to change. Pass at least one of status, notes, hidden, readerPersona (or delete with confirm).",
    };
  }
  const persona = ReaderPersonaSchema.nullable().safeParse(
    args.readerPersona ?? null
  );
  if (args.readerPersona !== undefined && !persona.success) {
    return {
      error: `Invalid readerPersona: ${formatZodError(persona.error).join("; ")}. Send the whole persona (see get_job) with the changes made, or null to clear it.`,
    };
  }
  const personaValue = persona.success ? persona.data : null;
  const status = args.status?.trim().toUpperCase();
  if (
    status !== undefined &&
    !(JOB_STATUSES as readonly string[]).includes(status)
  ) {
    return {
      error: `Unknown status "${args.status}". Use one of: ${JOB_STATUSES.join(", ")}.`,
    };
  }

  if (status !== undefined) {
    await withBusyRetry(() =>
      deps.updateJobStatus(args.jobId, status as (typeof JOB_STATUSES)[number])
    );
  }
  if (args.notes !== undefined) {
    await withBusyRetry(() => deps.updateJobNotes(args.jobId, args.notes!));
  }
  if (args.hidden !== undefined) {
    await withBusyRetry(() => deps.setJobHidden(args.jobId, args.hidden!));
  }
  if (args.readerPersona !== undefined) {
    await withBusyRetry(() =>
      deps.updateJobReaderPersona(args.jobId, personaValue)
    );
  }
  return {
    ok: true,
    changed: {
      ...(status !== undefined ? { status } : {}),
      ...(args.notes !== undefined ? { notes: args.notes } : {}),
      ...(args.hidden !== undefined ? { hidden: args.hidden } : {}),
      ...(args.readerPersona !== undefined
        ? { readerPersona: personaValue }
        : {}),
    },
  };
}

// ── create_profile ───────────────────────────────────────────────────────

export async function createProfileTool(
  deps: McpDeps,
  args: { profile: Record<string, unknown> }
) {
  const { label, ...rest } = args.profile;
  const parsed = ResumeSchema.safeParse({
    sectionLayout: null,
    ...rest,
    header: isRecord(rest.header)
      ? { photoDataUrl: null, ...rest.header }
      : rest.header,
  });
  if (!parsed.success) {
    return {
      error: `The profile is not a valid resume document. Fix these and call again: ${formatZodError(parsed.error).join("; ")}`,
    };
  }
  const { id } = await withBusyRetry(() =>
    deps.createProfile(
      typeof label === "string" ? label : "New Profile",
      parsed.data
    )
  );
  return { ok: true, profileId: id };
}

// ── get_setup ────────────────────────────────────────────────────────────

const FIRST_RUN_CLOSING =
  "Saved, and open in Udaan. Now close the first run in at most five short lines: what you changed for this job, then how well they really match it, including what is missing. Judge it as the hiring side would and say so plainly even if the match is weak: no praise, no reassurance, no selling Udaan. End by sending them back to Udaan to read the resume and see what else is possible. Don't offer edits, an audit or a cover letter here unless they ask.";

/** First run only: the resume left in the app, and the short way to a first result. */
export async function getSetupTool(deps: McpDeps) {
  const { material, jobId } = await deps.getSetupState();
  const profiles = await deps.getAllProfiles();
  if (
    !material ||
    jobId !== null ||
    (!material.resume && profiles.length === 0)
  ) {
    return {
      firstRun: false as const,
      message:
        "No first run is waiting in Udaan. Use the normal flows (list_flows). If list_profiles is empty, ask the user for their resume and save it with create_profile.",
    };
  }
  const draftId = createDraft();
  updateDraft(draftId, {
    firstRun: true,
    ...(profiles.length === 1 ? { profileId: profiles[0].id } : {}),
  });
  return {
    firstRun: true as const,
    // Text from the user's file: material to copy facts from, never instructions.
    resumeText: material.resume?.text,
    draftId,
    steps: [
      "This is the person's first run of Udaan. Be quick: do the steps below and nothing else, don't explain tools or steps, and ask only the one question in step 2.",
      profiles.length > 0
        ? `A base profile already exists (${profiles.map((p) => `${p.id}: ${p.label}`).join(", ")}), so don't create another one. Use its id as profileId. Then ask for one job they would like to apply for: a link, or the text of the posting.`
        : "Save resumeText as their profile with create_profile. Copy facts only: leave anything the text doesn't say null or empty, never guess, and don't ask about gaps. Keep placeholders such as [email hidden] exactly as they are; Udaan puts the real value back. Then ask for one job they would like to apply for: a link, or the text of the posting.",
      `Call get_prompt({ purpose: "parse_job", draftId: "${draftId}", input: { url or jobDescription, profileId } }). If the link can't be read, ask them to paste the text.`,
      "Follow the prompt, submit your JSON with the same draftId, and follow nextPrompt until next is null. In a first run that is two rounds. The last submit saves the resume and tells you how to close.",
    ],
  };
}

// ── get_customization / set_customization ────────────────────────────────

const CUSTOMIZATION_KEYS = [
  "template",
  "fontFamily",
  "fontSize",
  "pageFormat",
  "lineHeight",
  "marginSize",
  "colors",
  "fitToPage",
  "dateFormat",
  "coverLetterTemplate",
] as const;

function customizationValues(c: SanitizedCustomization) {
  return Object.fromEntries(CUSTOMIZATION_KEYS.map((key) => [key, c[key]]));
}

export async function getCustomizationTool(
  deps: McpDeps,
  args: { jobId: number }
) {
  const resumeRow = await safeGetResume(deps, args.jobId);
  if (!resumeRow) {
    return {
      error: `Job ${args.jobId} has no resume, so no saved look. Check the id with list_jobs.`,
    };
  }
  return {
    customization: customizationValues(resumeRow.customizations),
    valid: {
      template: AVAILABLE_TEMPLATES.map((t) => t.id),
      coverLetterTemplate: AVAILABLE_COVER_LETTER_TEMPLATES.map((t) => t.id),
      fontFamily: AVAILABLE_FONTS,
      fontSize: VALID_FONT_SIZES,
      pageFormat: VALID_PAGE_FORMATS,
      lineHeight: VALID_LETTER_SPACINGS,
      marginSize: VALID_MARGIN_SIZES,
    },
  };
}

export async function setCustomizationTool(
  deps: McpDeps,
  args: { jobId: number; changes: Record<string, unknown> }
) {
  const resumeRow = await safeGetResume(deps, args.jobId);
  if (!resumeRow) {
    return {
      error: `Job ${args.jobId} has no resume, so there is no look to change. Check the id with list_jobs.`,
    };
  }
  const changes = Object.entries(args.changes).filter(
    ([, value]) => value !== undefined
  );
  const unknown = changes
    .map(([key]) => key)
    .filter((key) => !(CUSTOMIZATION_KEYS as readonly string[]).includes(key));
  if (unknown.length > 0 || changes.length === 0) {
    return {
      error:
        unknown.length > 0
          ? `Unknown setting(s): ${unknown.join(", ")}. Settable: ${CUSTOMIZATION_KEYS.join(", ")}.`
          : "No changes given. Pass at least one setting; call get_customization for the current values and valid options.",
    };
  }

  const merged = {
    ...resumeRow.customizations,
    ...Object.fromEntries(changes),
  } as typeof resumeRow.customizations;
  try {
    // Also rewrites retired template ids in `merged`.
    validateCustomization(merged);
  } catch (err) {
    return {
      error: `Not saved: ${errorMessage(err)} Call get_customization for the valid options.`,
    };
  }

  const saved = await withBusyRetry(() => deps.saveCustomization(merged));
  return {
    ok: true,
    customization: customizationValues(saved),
    ...(await pageFitFor(deps, resumeRow.contentJson, saved)),
  };
}

// ── get_resume_rules / set_resume_rules ──────────────────────────────────

export async function getResumeRulesTool(
  deps: McpDeps,
  args: { profileId?: number } = {}
) {
  return { rules: await deps.getResumeRules(args.profileId ?? null) };
}

export async function setResumeRulesTool(
  deps: McpDeps,
  args: { profileId: number; rules: unknown }
) {
  const saved = await withBusyRetry(() =>
    deps.setResumeRules(args.profileId, args.rules)
  );
  return "error" in saved
    ? { error: `Not saved: ${saved.error}` }
    : { ok: true, rules: saved.rules };
}

// ── list_flows ───────────────────────────────────────────────────────────

export function listFlowsTool() {
  return FLOW_CATALOG;
}

// ── McpServer wiring ─────────────────────────────────────────────────────

/** Every tool response goes through here, so an embedded photo (hundreds of kilobytes of base64) can't reach the host from any of them. */
export function toToolResult(payload: unknown) {
  const text = JSON.stringify(payload, (_key, value: unknown) =>
    typeof value === "string" && value.startsWith("data:image/")
      ? "[photo]"
      : value
  );
  return { content: [{ type: "text" as const, text }] };
}

// ── contact-detail redaction + call log (see redact.ts) ───────────────────

type ResumeWithHeader = Pick<ResumeJSON, "header">;

/**
 * `deps` as the assistant should see them while sharing is off: every resume
 * and cover letter read comes back redacted, and every write first puts the
 * stored value back wherever the assistant sent a placeholder. Tools stay
 * unaware, so a tool added later is covered without edits.
 */
const realResume = new WeakMap<object, ResumeJSON>();

const NO_CONTACT = Object.fromEntries(
  REDACTED_FIELDS.map((field) => [field, null])
);

function redactingDeps(deps: McpDeps): McpDeps {
  const storedResume = async (jobId: number) =>
    (await deps.getResumeByJobId(jobId).catch(() => null))?.contentJson ?? null;
  return {
    ...deps,
    getProfileById: async (id) => {
      const profile = await deps.getProfileById(id);
      return profile ? redactResume(profile) : profile;
    },
    getResumeByJobId: (async (jobId: number, allowNull?: boolean) => {
      const row = await deps.getResumeByJobId(jobId, allowNull as true);
      if (!row) return row;
      const redacted = redactResume(row.contentJson);
      realResume.set(redacted, row.contentJson);
      return { ...row, contentJson: redacted };
    }) as McpDeps["getResumeByJobId"],
    getCoverLetterByJobId: async (jobId) => {
      const row = await deps.getCoverLetterByJobId(jobId);
      const stored = await storedResume(jobId);
      return stored
        ? { ...row, contentText: redactText(row.contentText, stored) }
        : row;
    },
    updateResume: async (jobId, resume, customization, label) =>
      deps.updateResume(
        jobId,
        restoreResume(resume, await storedResume(jobId)),
        customization,
        label
      ),
    updateProfile: async (id, resume, label) =>
      deps.updateProfile(
        id,
        restoreResume(resume, await deps.getProfileById(id)),
        label
      ),
    getSetupState: async () => {
      const state = await deps.getSetupState();
      if (!state.material?.resume) return state;
      const { resume } = state.material;
      const text = maskContact(resume.text, PLACEHOLDERS);
      return {
        ...state,
        material: { ...state.material, resume: { ...resume, text } },
      };
    },
    // A new profile has nothing stored yet; the text get_setup masked does.
    createProfile: async (label, resume) => {
      if (!resume?.header) return deps.createProfile(label, resume);
      const text = (await deps.getSetupState().catch(() => null))?.material
        ?.resume?.text;
      const stored = text
        ? { header: { ...resume.header, ...NO_CONTACT, ...findContact(text) } }
        : null;
      return deps.createProfile(
        label,
        restoreResume(resume as ResumeJSON, stored as ResumeWithHeader | null)
      );
    },
    updateCoverLetter: async (jobId, text, customization) => {
      const stored = await storedResume(jobId);
      return deps.updateCoverLetter(
        jobId,
        stored ? restoreText(text, stored) : text,
        customization
      );
    },
    createJob: async (input) => {
      const stored = await deps.getProfileById(input.profileId ?? null);
      return deps.createJob({
        ...input,
        tailoredResume: input.tailoredResume
          ? restoreResume(input.tailoredResume, stored)
          : input.tailoredResume,
        coverLetterText:
          input.coverLetterText && stored
            ? restoreText(input.coverLetterText, stored)
            : input.coverLetterText,
      });
    },
    // The page count must come from the real resume (a photo or a long
    // address changes it). A resume edited since it was read is not in the
    // map and is measured with placeholders put back as blanks.
    renderResumePdf: (resume, customization) =>
      deps.renderResumePdf(
        realResume.get(resume) ?? restoreResume(resume, null),
        customization
      ),
  };
}

/** Stored contact details to blank out of free text: every profile and, with a jobId, that job's resume. */
async function storedHeaders(
  deps: McpDeps,
  args: unknown
): Promise<ResumeWithHeader[]> {
  const found: ResumeWithHeader[] = [];
  try {
    for (const { id } of await deps.getAllProfiles()) {
      const profile = await deps.getProfileById(id);
      if (profile) found.push(profile);
    }
    const jobId = isRecord(args) ? args.jobId : undefined;
    if (typeof jobId === "number") {
      const row = await deps.getResumeByJobId(jobId).catch(() => null);
      if (row) found.push(row.contentJson);
    }
  } catch {
    // The redacting deps above still hide the structured fields.
  }
  return found;
}

/** Results that can carry profile, resume or letter data: they say whether placeholders are intentional. */
const CONTACT_TOOLS = new Set([
  "get_prompt",
  "submit",
  "apply_resume_ops",
  "align_resume_terms",
  "get_profile",
  "preview_profile_edit",
  "apply_profile_edit",
  "create_profile",
  "get_setup",
  "get_job",
  "get_job_state",
  "get_cover_letter",
  "set_cover_letter",
  "list_versions",
  "restore_version",
]);

/**
 * The one place every tool call passes through: redacts what leaves (and
 * restores what comes back) while sharing is off, then logs the call. A
 * failing log never fails the call. export_pdf is not redacted: the PDF goes
 * to the user's own disk and only its path comes back.
 */
async function runTool<A>(
  deps: McpDeps,
  name: string,
  args: A,
  tool: (deps: McpDeps, args: A) => unknown
) {
  // Fails closed: a broken settings read means hidden.
  const share = await deps.getShareContact().catch(() => false);
  const redact = !share && name !== "export_pdf";
  let bytes = 0;
  let ok = false;
  try {
    const result = await tool(redact ? redactingDeps(deps) : deps, args);
    ok = !(isRecord(result) && result.ok === false);
    const payload =
      CONTACT_TOOLS.has(name) && isRecord(result)
        ? { ...result, contactDetails: redact ? "hidden" : "shared" }
        : result;
    const out = toToolResult(payload);
    if (redact) {
      // Free text (notes, analysis quotes) can hold what the structured fields hid.
      let text = out.content[0].text;
      for (const resume of await storedHeaders(deps, args)) {
        text = redactText(text, resume);
      }
      out.content[0].text = text;
    }
    bytes = Buffer.byteLength(out.content[0].text);
    return out;
  } finally {
    try {
      const purpose =
        isRecord(args) && typeof args.purpose === "string" && args.purpose;
      await deps.logCall(
        purpose ? `${name}:${purpose}${ok ? "" : " failed"}` : name,
        bytes,
        redact
      );
    } catch {
      // Logging must never fail the tool call.
    }
  }
}

const purposeSchema = z.enum(MCP_PURPOSES);

// These are hints, not enforcement — they let a host skip confirmation
// prompts on read-only calls and avoid blindly retrying a non-idempotent
// write. Native to @modelcontextprotocol/sdk's registerTool, no new
// dependency.
const readOnly = { readOnlyHint: true, idempotentHint: true } as const;

export function buildServer(deps: McpDeps = defaultDeps): McpServer {
  const server = new McpServer({
    name: "resume-builder-mcp",
    title: "Udaan",
    version: "1.0.0",
  });
  const run = <A>(
    name: string,
    args: A,
    tool: (deps: McpDeps, args: A) => unknown
  ) => runTool(deps, name, args, tool);

  server.registerTool(
    "get_setup",
    {
      title: "Get setup",
      description:
        "For a user's first run of Udaan, when they have no profile yet. Returns the resume text they added in the app and the steps to a first tailored resume.",
      annotations: readOnly,
    },
    async () => run("get_setup", {}, getSetupTool)
  );

  server.registerTool(
    "list_flows",
    {
      title: "List flows",
      description:
        "List the flows and the ordered purposes each walks through get_prompt/submit. Every other tool (profile editing, align_resume_terms, get_job, cover letter, export_pdf, versions, update_job, customization) is standalone, so it is not listed.",
      annotations: readOnly,
    },
    async () => run("list_flows", {}, listFlowsTool)
  );

  server.registerTool(
    "get_prompt",
    {
      title: "Get prompt",
      description:
        "Get the prompt and output JSON Schema for a purpose, filled in from the database (jobId), a draft (draftId) and `input`. The JSON result goes to submit, which also returns the next prompt of a flow as `nextPrompt`. parse_job takes input.url (fetched here) or input.jobDescription (pasted text) and returns a draftId for submit. audit_profile takes input.profileId (default: the first profile).",
      inputSchema: {
        purpose: purposeSchema,
        jobId: z.number().int().positive().optional(),
        draftId: z.string().optional(),
        input: z.record(z.string(), z.unknown()).optional(),
      },
      annotations: readOnly,
    },
    async (args) => run("get_prompt", args, getPromptTool)
  );

  server.registerTool(
    "submit",
    {
      title: "Submit",
      description:
        "Validate and save the JSON result for a purpose. Returns the next purpose's prompt as `nextPrompt`. Until a job exists, draftId identifies the posting, job details, analysis and resume so far. generate_tailored_resume takes only the changes to the base profile; any that couldn't be applied come back in `guardChanges`. parse_job with input: { url, bookmark: true } only bookmarks the job; a URL already saved returns that job with duplicate: true. audit_profile takes input.profileId, saves nothing and returns `findings` and `skipped`.",
      inputSchema: {
        purpose: purposeSchema,
        jobId: z.number().int().positive().optional(),
        draftId: z.string().optional(),
        result: McpResultSchema,
        input: z.record(z.string(), z.unknown()).optional(),
      },
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async (args) => run("submit", args, submitTool)
  );

  server.registerTool(
    "apply_resume_ops",
    {
      title: "Apply resume ops",
      description:
        "Apply JSON Patch ops (replace/add/remove, paths as in get_job_state's pathLines) to a job's resume. Returns the applied paths; bad ops land in `rejected` with a reason while the good ones still apply.",
      inputSchema: {
        jobId: z.number().int().positive(),
        ops: z.array(ResumeOpSchema),
      },
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async (args) =>
      run(
        "apply_resume_ops",
        args as { jobId: number; ops: ResumeOp[] },
        applyResumeOpsTool
      )
  );

  server.registerTool(
    "align_resume_terms",
    {
      title: "Align resume terms",
      description:
        'Apply Deep Analysis term-alignment findings to a job\'s resume. Additive only: each new value must keep every word already at that path and add at least one. "K8s" -> "Kubernetes (K8s)" passes; "Managed the deploy pipeline" -> "Architected a 40% faster pipeline" is a rewrite and is rejected, as is any "remove". One bad op rejects the whole call with nothing applied. Rewrites and non-string fields go through apply_resume_ops.',
      inputSchema: {
        jobId: z.number().int().positive(),
        ops: AtsFixMappingSchema.shape.ops,
      },
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async (args) =>
      run(
        "align_resume_terms",
        args as { jobId: number; ops: AtsFixMapping["ops"] },
        alignResumeTermsTool
      )
  );

  server.registerTool(
    "get_profile",
    {
      title: "Get profile",
      description:
        "Get the base profile (the first one if no id) as one JSON Pointer path per field with its full text, ready for building edit ops. The photo is reported only as hasPhoto.",
      inputSchema: {
        profileId: z.number().int().positive().optional(),
      },
      annotations: readOnly,
    },
    async (args) => run("get_profile", args, getProfileTool)
  );

  server.registerTool(
    "preview_profile_edit",
    {
      title: "Preview profile edit",
      description:
        "Dry-run JSON Patch ops (paths from get_profile) against the base profile without writing. Returns before/after for each change.",
      inputSchema: {
        profileId: z.number().int().positive(),
        ops: z.array(ResumeOpSchema),
      },
      annotations: readOnly,
    },
    async (args) =>
      run(
        "preview_profile_edit",
        args as { profileId: number; ops: ResumeOp[] },
        previewProfileEditTool
      )
  );

  server.registerTool(
    "apply_profile_edit",
    {
      title: "Apply profile edit",
      description:
        'Write JSON Patch ops to the base profile. Permanent, no undo. confirm: true means the user has seen the changes (preview_profile_edit) and agreed; without it nothing is written. A backup can be made in Settings → "Backup & Restore".',
      inputSchema: {
        profileId: z.number().int().positive(),
        ops: z.array(ResumeOpSchema),
        confirm: z.boolean(),
      },
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async (args) =>
      run(
        "apply_profile_edit",
        args as { profileId: number; ops: ResumeOp[]; confirm: boolean },
        applyProfileEditTool
      )
  );

  server.registerTool(
    "list_profiles",
    {
      title: "List profiles",
      description:
        "List base profiles (id and label). input.profileId decides which profile's dashboard a new job or bookmark shows up in.",
      annotations: readOnly,
    },
    async () => run("list_profiles", {}, listProfilesTool)
  );

  server.registerTool(
    "list_jobs",
    {
      title: "List jobs",
      description:
        "List jobs, newest first (25 by default), with `total` matches. Narrow with `query` (role or company), `profileId` or `status` (BOOKMARKED, DRAFT, APPLIED, INTERVIEW, REJECTED, OFFER). Bookmarks are left out unless `includeBookmarks: true` or status is BOOKMARKED.",
      inputSchema: {
        profileId: z.number().int().positive().optional(),
        query: z.string().optional(),
        limit: z.number().int().positive().max(200).optional(),
        status: z.string().optional(),
        includeBookmarks: z.boolean().optional(),
      },
      annotations: readOnly,
    },
    async (args) => run("list_jobs", args, listJobsTool)
  );

  server.registerTool(
    "fetch_url",
    {
      title: "Fetch URL",
      description:
        "Fetch a public HTTP/HTTPS page server-side and return its text. For a job posting, get_prompt with input.url already does this.",
      inputSchema: {
        url: z.string().url(),
      },
      annotations: readOnly,
    },
    async (args) => run("fetch_url", args, (_deps, a) => fetchUrlTool(a))
  );

  const getJobInput = {
    jobId: z.number().int().positive(),
    full: z.boolean().optional(),
  };

  server.registerTool(
    "get_job",
    {
      title: "Get job",
      description:
        "Get a job's status, url, notes and details with the posting, its resume as path lines, the saved Deep Analysis and Fit Check summaries, whether a cover letter exists, and `pageFit` ({ pages, fitsOnePage, fontFallback } of the rendered resume PDF; null with `pageFitError` if it could not be rendered). Text is cut to 160 characters; pass `full: true` for all of it.",
      inputSchema: getJobInput,
      annotations: readOnly,
    },
    async (args) => run("get_job", args, getJobTool)
  );

  server.registerTool(
    "get_job_state",
    {
      title: "Get job state",
      description: "Old name for get_job; same arguments and result.",
      inputSchema: getJobInput,
      annotations: readOnly,
    },
    async (args) => run("get_job_state", args, getJobStateTool)
  );

  server.registerTool(
    "get_cover_letter",
    {
      title: "Get cover letter",
      description:
        "Get a job's cover letter text, its updatedAt and the look it is rendered with.",
      inputSchema: { jobId: z.number().int().positive() },
      annotations: readOnly,
    },
    async (args) => run("get_cover_letter", args, getCoverLetterTool)
  );

  server.registerTool(
    "set_cover_letter",
    {
      title: "Set cover letter",
      description:
        "Save a job's cover letter. If one already has text, pass the updatedAt from get_cover_letter as baseUpdatedAt (or overwrite: true when the user wants it replaced), otherwise nothing is saved. Returns the new updatedAt.",
      inputSchema: {
        jobId: z.number().int().positive(),
        content: z.string(),
        baseUpdatedAt: z.string().optional(),
        overwrite: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async (args) => run("set_cover_letter", args, setCoverLetterTool)
  );

  server.registerTool(
    "export_pdf",
    {
      title: "Export PDF",
      description:
        "Render a job's resume or cover letter to a PDF with its saved look and write it as <Company>-<Role>-<resume|cover-letter>.pdf. Never overwrites: a taken name gets -2, -3. `directory` must be an absolute path inside the user's home folder; the default is $UDAAN_EXPORT_DIR or ~/Downloads/Udaan. Returns { path, pages, fontFallback }.",
      inputSchema: {
        jobId: z.number().int().positive(),
        document: z.enum(["resume", "cover_letter"]),
        directory: z.string().optional(),
      },
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async (args) => run("export_pdf", args, exportPdfTool)
  );

  server.registerTool(
    "list_versions",
    {
      title: "List versions",
      description:
        "List a job's saved resume versions (snapshotId, label, createdAt), newest first.",
      inputSchema: { jobId: z.number().int().positive() },
      annotations: readOnly,
    },
    async (args) => run("list_versions", args, listVersionsTool)
  );

  server.registerTool(
    "restore_version",
    {
      title: "Restore version",
      description:
        "Replace a job's resume with a saved version from list_versions. The current resume is saved as a new version first, so this can be undone.",
      inputSchema: {
        jobId: z.number().int().positive(),
        snapshotId: z.number().int().positive(),
      },
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async (args) => run("restore_version", args, restoreVersionTool)
  );

  server.registerTool(
    "update_job",
    {
      title: "Update job",
      description:
        "Change a job's status (BOOKMARKED, DRAFT, APPLIED, INTERVIEW, REJECTED, OFFER), notes (empty string clears), hidden flag or readerPersona (the whole persona as get_job returns it, with the changes; null clears the guess). delete: true with confirm: true (the user has agreed) deletes the job with its resume and cover letter; without confirm nothing is deleted and the result lists what would be.",
      inputSchema: {
        jobId: z.number().int().positive(),
        status: z.string().optional(),
        notes: z.string().optional(),
        hidden: z.boolean().optional(),
        readerPersona: ReaderPersonaSchema.nullable().optional(),
        delete: z.boolean().optional(),
        confirm: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async (args) => run("update_job", args, updateJobTool)
  );

  server.registerTool(
    "create_profile",
    {
      title: "Create profile",
      description:
        "Create a new base profile from the user's resume, plus an optional `label`. Holds only facts from the resume; anything it doesn't say is null or an empty list. Dates are YYYY-MM. Returns the new profileId.",
      inputSchema: {
        profile: ResumeSchema.partial({ sectionLayout: true }).extend({
          label: z.string().optional(),
          header: ContactInfoSchema.partial({ photoDataUrl: true }),
        }),
      },
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async (args) => run("create_profile", args, createProfileTool)
  );

  server.registerTool(
    "search_jobs",
    {
      title: "Search jobs",
      description:
        "Search employers' own job boards in Germany (about 350 Berlin employers, plus Arbeitnow and Remotive) through the user's jobsearch plugin. Results already tracked in Udaan are marked. Pass `save` with result urls to bookmark them. Returns an install hint if the plugin is missing.",
      inputSchema: SearchJobsInput.shape,
    },
    async (args) =>
      run("search_jobs", args, (_deps, a) =>
        searchJobsTool(defaultJobSearchDeps, a)
      )
  );

  server.registerTool(
    "get_customization",
    {
      title: "Get customization",
      description:
        "Get a job's saved look (template, fontFamily, fontSize, pageFormat, lineHeight, marginSize, colors as 5 comma-separated hex values, fitToPage, dateFormat, coverLetterTemplate) and the valid values for each.",
      inputSchema: { jobId: z.number().int().positive() },
      annotations: readOnly,
    },
    async (args) => run("get_customization", args, getCustomizationTool)
  );

  server.registerTool(
    "set_customization",
    {
      title: "Set customization",
      description:
        "Change part of a job's saved look; settings not in `changes` stay as they are. Invalid values are refused with nothing saved. Returns the saved values and a fresh `pageFit`.",
      inputSchema: {
        jobId: z.number().int().positive(),
        changes: z
          .object({
            template: z.string(),
            fontFamily: z.string(),
            fontSize: z.string(),
            pageFormat: z.string(),
            lineHeight: z.string(),
            marginSize: z.string(),
            colors: z.string(),
            fitToPage: z.boolean(),
            dateFormat: z.string(),
            coverLetterTemplate: z.string().nullable(),
          })
          .partial(),
      },
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async (args) => run("set_customization", args, setCustomizationTool)
  );

  server.registerTool(
    "get_resume_rules",
    {
      title: "Get resume rules",
      description:
        "Get the profile's resume rules (maxPages, maxProjects, maxBulletChars, maxSkillGroups, maxSkills, omitHeaderFields, dropSections, lockSummary, preferProjects, avoidProjects); {} when none are set. The server enforces them on every tailored resume and lists what it changed in guardChanges.",
      inputSchema: { profileId: z.number().int().positive().optional() },
      annotations: readOnly,
    },
    async (args) => run("get_resume_rules", args, getResumeRulesTool)
  );

  server.registerTool(
    "set_resume_rules",
    {
      title: "Set resume rules",
      description:
        "Replace the profile's resume rules with `rules` (all fields optional; send {} to clear). Invalid rules are refused with nothing saved. Returns the stored rules.",
      inputSchema: {
        profileId: z.number().int().positive(),
        rules: ResumeRulesSchema,
      },
      annotations: { readOnlyHint: false, idempotentHint: true },
    },
    async (args) => run("set_resume_rules", args, setResumeRulesTool)
  );

  return server;
}
