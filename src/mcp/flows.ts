/**
 * Flow catalog for the MCP server — mirrors the in-app pipelines
 * (`src/app/job/new/page.tsx`'s `GENERATION_STEPS`, the Deep Analysis /
 * Fit Check drawers) as
 * data, so `list_flows` and `get_prompt`/`submit`'s `next` field can stay in
 * sync by construction.
 *
 * `analyze_document` is the one purpose reused by two flows with different
 * successors (add_job: score the base profile before tailoring; document_fix:
 * score the already-tailored resume, then align terms and apply) — rather
 * than adding a `flow` parameter to every tool, `nextPurposeFor`
 * disambiguates the same way `server.ts` already needs to for context
 * hydration: whether the job already has a tailored resume.
 */
import { PromptPurpose } from "@/lib/llm/prompts";

export interface McpFlow {
  name: string;
  description: string;
  purposes: PromptPurpose[];
}

export const FLOW_CATALOG: McpFlow[] = [
  {
    name: "add_job",
    description:
      "Parse a job posting, run Deep Analysis on the base profile against it, tailor a resume, then draft a cover letter — creates a new job.",
    purposes: [
      "parse_job",
      "analyze_document",
      "generate_tailored_resume",
      "generate_cover_letter",
    ],
  },
  {
    name: "edit",
    description:
      "Route a free-text edit instruction to the resume fields it targets, then apply the change with apply_resume_ops.",
    purposes: ["extract_fields_to_edit"],
  },
  {
    name: "document_fix",
    description:
      "Run Deep Analysis on an existing job's tailored resume (correctness, impact, keyword, duplication, provenance, and title findings — lint findings are merged in automatically). These are mistakes for the user to fix by hand; only if they ask you to apply some, turn those findings into ops: form-only alignment swaps (acronym/expansion, alias matching) go through the align_resume_terms tool, everything else through apply_resume_ops directly.",
    purposes: ["analyze_document"],
  },
  {
    name: "cover_letter",
    description:
      "Regenerate the cover letter for an existing job (tone/style carried in `input.styleGuide`).",
    purposes: ["generate_cover_letter"],
  },
  {
    name: "bookmark",
    description:
      "Save a job posting for later without generating anything: get_prompt parse_job with input.url, then submit parse_job with the returned draftId and input.bookmark: true.",
    purposes: ["parse_job"],
  },
  {
    name: "fit_check",
    description:
      "The reader's blunt first impression of an existing job's tailored resume: one paragraph (what they notice, what is missing for this job, whether they would read on and shortlist) plus a fit level (strong/stretch/reach/mismatch). This is a judgment, not a document edit: it proposes no changes — for line-level mistakes, use the document_fix flow instead.",
    purposes: ["analyze_fit"],
  },
  {
    name: "review",
    description:
      "One review of an existing job's tailored resume, as the app's Review screen does it: first analyze_fit (the reader's one-paragraph first impression plus a fit level; never an edit), then analyze_document (a list of mistakes: typos, grammar, wording, AI-sounding phrasing, layout). The user fixes the mistakes by hand; only if they ask you to apply some, turn those findings into ops with apply_resume_ops. Call get_prompt and submit for each purpose in that order; they stay separate, so an impression never becomes an invented edit. Both prompts read the PDF the reader opens (page count, what sits on page 1) and write for the job's reader persona (see get_job). The single-purpose fit_check and document_fix flows still work.",
    purposes: ["analyze_fit", "analyze_document"],
  },
  {
    name: "audit_profile",
    description:
      "Audit a base profile (input.profileId; the first profile if omitted) for what is missing or weak, so every resume derived from it starts from a better base. Run it when a profile is set up and before the first tailoring. submit returns this server's deterministic findings first (missing basics, dates, timeline gaps, language levels, links), then yours. Findings with a `question` need an answer from the user: walk through them one at a time, never answer for them. A `suggestion` only rewords what is there. Write accepted changes with preview_profile_edit then apply_profile_edit; never apply a change the user has not confirmed. There is no other write tool for this flow.",
    purposes: ["audit_profile"],
  },
];

/**
 * The next purpose after `purpose` in its flow, or `null` if it's a flow's
 * last `get_prompt`/`submit` step (later steps in that flow are
 * `apply_resume_ops`/`align_resume_terms` calls, not another purpose).
 *
 * `hasResume` disambiguates `analyze_document`'s two callers: false means no
 * tailored resume exists yet for the job (add_job, scoring the base
 * profile, then continuing on to generate_tailored_resume), true means one
 * already does (document_fix, scoring it directly — the flow ends here,
 * the caller turns findings into ops itself).
 *
 * `firstRun` (a draft from get_setup) is the short add_job for somebody who
 * has never seen a result: no analysis and no cover letter.
 */
export function nextPurposeFor(
  purpose: PromptPurpose,
  {
    hasResume = false,
    firstRun = false,
  }: { hasResume?: boolean; firstRun?: boolean } = {}
): PromptPurpose | null {
  switch (purpose) {
    case "parse_job":
      return firstRun ? "generate_tailored_resume" : "analyze_document";
    case "analyze_document":
      return hasResume ? null : "generate_tailored_resume";
    case "generate_tailored_resume":
      return firstRun ? null : "generate_cover_letter";
    case "generate_cover_letter":
    case "extract_fields_to_edit":
    case "analyze_fit":
    case "audit_profile":
      return null;
    // Base-profile builder purposes and generate_text/parse_resume are
    // never exposed via MCP (see server.ts's MCP_PURPOSES allowlist) — no
    // flow reaches them.
    default:
      return null;
  }
}
