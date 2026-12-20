/**
 * Resume-domain LLM operations.
 *
 * @pranavraut033/llm-core's `LLMProvider` base class is domain-agnostic and
 * only ships `runLLM`/`runStructuredLLM`/`generateText`. The resume-specific
 * operations (generate resume, analyze fit, etc.) that used to live as
 * methods on the project's own base class are free functions here instead —
 * they take a provider instance and use only its public API plus the
 * domain prompt system and Zod schemas.
 */
import { LLMProvider } from "@pranavraut033/llm-core";

import { PromptSystem, ResolvedPrompt } from "@/lib/llm/prompts";
import { ParsedJobSchema } from "@/lib/llm/prompts/templates/parsing";
import { RenderedView } from "@/lib/pdf/renderedView";
import { lintResume } from "@/lib/proofread/lint";
import { applyTailorPatch, TailorPatchSchema } from "@/lib/resume/tailorPatch";
import {
  DocumentAnalysisJSON,
  DocumentAnalysisPromptInput,
  DocumentAnalysisSchema,
  DocumentFinding,
} from "@/types/documentAnalysis";
import {
  FitCheckJSON,
  FitCheckPromptInput,
  FitCheckSchema,
} from "@/types/fitCheck";
import { toJobDetails } from "@/types/jobExtraction";
import {
  ResumePromptInput,
  CoverLetterPromptInput,
  LLMGenerationOptions,
  LLMResult,
  CoverLetterGenerationResult,
  JobParsingResult,
  PromptMessage,
  ResumeGenerationResult,
  ResumeParsingResult,
} from "@/types/llm";
import { ProfileAuditJSON, ProfileAuditSchema } from "@/types/profileAudit";
import { ResumeImportSchema, ResumeJSON } from "@/types/resume";
import { ResumeRules } from "@/types/resumeRules";

// ponytail: ResumeSchema allows empty arrays (a resume mid-edit is valid), so
// Zod alone can't catch a model that silently drops every section — observed
// live with Ollama, where a truncated/degenerate structured-output response
// still parses as a "valid" empty resume and overwrites the real one. Refuse
// to apply a tailored resume that has fewer populated sections than the
// profile it was built from, rather than trusting schema validity alone.
export function assertResumeNotGutted(base: ResumeJSON, tailored: ResumeJSON) {
  const gutted = (
    [
      ["summary", base.summary.trim(), tailored.summary.trim()],
      ["experience", base.experience.length, tailored.experience.length],
      ["skills", base.skills.length, tailored.skills.length],
      ["education", base.education.length, tailored.education.length],
    ] as const
  )
    .filter(([, baseHasContent, tailoredHasContent]) =>
      typeof baseHasContent === "string"
        ? baseHasContent && !tailoredHasContent
        : baseHasContent > 0 && tailoredHasContent === 0
    )
    .map(([field]) => field);

  if (gutted.length > 0) {
    throw new Error(
      `Model returned a resume with ${gutted.join(", ")} emptied out — refusing to apply. This usually means the output got truncated (try a model/provider with a larger context window).`
    );
  }
}

export async function generateResume(
  provider: LLMProvider,
  input: ResumePromptInput & { rules?: ResumeRules },
  options: LLMGenerationOptions
): Promise<ResumeGenerationResult> {
  const resolvedPrompt = PromptSystem.generatePrompt(
    "generate_tailored_resume",
    {
      baseProfile: input.baseProfile,
      jobDetails: input.jobDetails,
      atsAnalysis: input.atsAnalysis ?? undefined,
      rules: input.rules,
    }
  );

  const { result, usage } = await provider.runStructuredLLM(
    resolvedPrompt,
    options,
    TailorPatchSchema,
    "TailorPatchSchema"
  );

  const tailored = applyTailorPatch(input.baseProfile, result, [], input.rules);
  assertResumeNotGutted(input.baseProfile, tailored);

  return { result: tailored, usage };
}

/**
 * `analyze_fit` — "should I apply, and what's blocking me?" Pure judgment
 * call, no deterministic merge step (unlike `analyzeDocument` below): there
 * is nothing lint.ts can check for a fit verdict.
 */
export function analyzeFit(
  provider: LLMProvider,
  input: FitCheckPromptInput & { rendered?: RenderedView | null },
  options: LLMGenerationOptions
): Promise<LLMResult<FitCheckJSON>> {
  const prompt = PromptSystem.generatePrompt("analyze_fit", {
    resume: input.resume,
    jobDetails: input.jobDetails,
    rendered: input.rendered,
  });

  return provider.runStructuredLLM(
    prompt,
    options,
    FitCheckSchema,
    "FitCheckSchema"
  );
}

/**
 * `audit_profile` — what is vague or unsupported in the base profile.
 * `profileFindings` lists what code already found so the model skips it. The
 * caller runs `guardProfileAuditFindings` on the result before showing it.
 */
export function auditProfileWording(
  provider: LLMProvider,
  input: { resumeFull: ResumeJSON; profileFindings?: string },
  options: LLMGenerationOptions
): Promise<LLMResult<ProfileAuditJSON>> {
  const prompt = PromptSystem.generatePrompt("audit_profile", {
    resumeFull: input.resumeFull,
    profileFindings: input.profileFindings,
  });

  return provider.runStructuredLLM(
    prompt,
    options,
    ProfileAuditSchema,
    "ProfileAuditSchema"
  );
}

// A finding's identity for cross-pass dedup: which leaf it lives at (`path`,
// replacing the old `field`, both now derivable from `path`) plus its
// normalized (case/whitespace-insensitive) `original` text. Lint findings
// are deterministic and their `suggestion` is safe to auto-apply, so when
// both passes report the same defect, the lint finding wins. Mirrored BY
// HAND in src/mcp/guards.ts's `documentFindingDedupeKey` — that server-side
// guard can't import this (it must never call an LLM, and this function is
// bundled with the LLM call below), so keep the two in sync manually.
function documentFindingDedupeKey(finding: DocumentFinding): string {
  return `${finding.path}::${finding.original.toLowerCase().replace(/\s+/g, " ").trim()}`;
}

export interface AnalyzeDocumentOptions extends LLMGenerationOptions {
  // lite/full prompt-depth switch — vary the input, never the output (see
  // templates/deep-analysis.ts's `{{#if fullMode}}` block). Defaults to
  // `true` (full) so a caller that doesn't resolve a preference gets today's
  // behavior, not a silent downgrade. Callers resolve this per-model from
  // src/store/modelStore.ts's `promptDepthByModel` (see LLMService.executeCall)
  // — there's no model→tier table here
  // by design, it would go stale every release.
  fullMode?: boolean;
}

/**
 * `analyze_document` — "what do I change in the document?" Merges the LLM
 * pass's findings with the deterministic `lintResume()` pass, lint winning
 * on any collision (same dedupe-key logic as the old `proofreadResume`, see
 * `documentFindingDedupeKey` above).
 */
export async function analyzeDocument(
  provider: LLMProvider,
  input: DocumentAnalysisPromptInput & { rendered?: RenderedView | null },
  options: AnalyzeDocumentOptions
): Promise<LLMResult<DocumentAnalysisJSON>> {
  const { fullMode = true, ...llmOptions } = options;

  const prompt = PromptSystem.generatePrompt("analyze_document", {
    resumeFull: input.resumeFull,
    jobDetails: input.jobDetails,
    baseProfile: input.baseProfile ?? undefined,
    rendered: input.rendered,
    fullMode,
  });

  const { result, usage } = await provider.runStructuredLLM(
    prompt,
    llmOptions,
    DocumentAnalysisSchema,
    "DocumentAnalysisSchema"
  );

  const lintFindings = lintResume(input.resumeFull, {
    jobDetails: input.jobDetails,
    rendered: input.rendered,
  });
  const lintKeys = new Set(lintFindings.map(documentFindingDedupeKey));
  // The model cannot reliably self-report which pass a finding "belongs
  // to" — it has no visibility into what lintResume() actually checks, and
  // in practice mislabels judgment categories (weak verbs, unquantified
  // claims, etc.) as source: "lint". That label gates auto-apply downstream
  // (only source === "lint" findings are auto-applied), so trusting
  // an LLM-supplied source would let a subjective call — including one
  // whose suggestion is a deletion — get silently applied. Only findings
  // that actually came out of lintResume() are source: "lint"; every model
  // finding is forced to "llm" regardless of what it claimed.
  const llmFindings = result.findings
    .filter((finding) => !lintKeys.has(documentFindingDedupeKey(finding)))
    .map((finding) => ({ ...finding, source: "llm" as const }));

  return {
    result: { ...result, findings: [...lintFindings, ...llmFindings] },
    usage,
  };
}

export async function generateCoverLetter(
  provider: LLMProvider,
  input: CoverLetterPromptInput,
  options: Omit<LLMGenerationOptions, "stream" | "onUsage">
): Promise<CoverLetterGenerationResult> {
  const resolvedPrompt = PromptSystem.generatePrompt("generate_cover_letter", {
    jobDetails: input.jobDetails,
    resume: input.resume,
    additionalInstructions: input.customInstructions,
    styleGuide: input.styleGuide,
  });
  const messages = toPromptMessages(resolvedPrompt);

  const { result, usage } = await provider.runLLM(messages, options);

  return { result, usage };
}

export async function parseJobDetails(
  provider: LLMProvider,
  description: string,
  options: LLMGenerationOptions
): Promise<JobParsingResult> {
  const template = PromptSystem.generatePrompt("parse_job", {
    jobDescription: description,
  });

  const { result, usage } = await provider.runStructuredLLM(
    template,
    options,
    ParsedJobSchema,
    "ParsedJobSchema"
  );
  return {
    result: {
      ...toJobDetails(result, description),
      readerPersona: result.readerPersona,
    },
    usage,
  };
}

export async function parseResume(
  provider: LLMProvider,
  resumeText: string,
  options: LLMGenerationOptions
): Promise<ResumeParsingResult> {
  const template = PromptSystem.generatePrompt("parse_resume", {
    resumeText,
  });
  const { result, usage } = await provider.runStructuredLLM(
    template,
    options,
    ResumeImportSchema,
    "ResumeImportSchema"
  );
  return {
    result: {
      ...result,
      header: { ...result.header, photoDataUrl: null },
      sectionLayout: null,
    },
    usage,
  };
}

// ponytail: LLMProvider.toPromptMessages is protected on the package's base
// class (an instance can't call it from outside), so this tiny conversion
// is duplicated here rather than exposed as a new public method upstream.
function toPromptMessages(resolved: ResolvedPrompt): PromptMessage[] {
  const withMessages = resolved as ResolvedPrompt & {
    messages?: PromptMessage[];
  };

  if (Array.isArray(withMessages.messages) && withMessages.messages.length) {
    return withMessages.messages;
  }

  const messages: PromptMessage[] = [];
  if (resolved.systemPrompt) {
    messages.push({ role: "system", content: resolved.systemPrompt });
  }
  if (resolved.userPrompt) {
    messages.push({ role: "user", content: resolved.userPrompt });
  }
  return messages;
}
