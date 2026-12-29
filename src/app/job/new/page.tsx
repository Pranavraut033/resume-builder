"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import {
  attachGeneratedMaterials,
  createJob,
  getJobById,
  updateJobTitleAndCompany,
} from "@/actions/job";
import { getAllProfiles } from "@/actions/profile";
import { fetchJobDescriptionFromUrl } from "@/actions/urlFetcher";
import { ModelSelector } from "@/components/ModelSelector";
import {
  BackButton,
  Button,
  PageHeader,
  SegmentedControl,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { useProfileQuery } from "@/hooks/useProfileQuery";
import {
  clearProfileSelection,
  useProfileSelection,
} from "@/hooks/useProfileSelection";
import {
  buildJobDetails,
  guessTitleAndCompany,
} from "@/lib/jobs/manualJobDetails";
import { startJobCreation } from "@/lib/jobs/runJobCreation";
import {
  COVER_LETTER_STYLES,
  CoverLetterStyleId,
  DEFAULT_COVER_LETTER_STYLE,
} from "@/lib/llm/prompts/coverLetterStyles";
import { createLogger } from "@/lib/logger";
import { SAMPLE_PROFILE_LABEL } from "@/lib/sample/fixtures";
import { useModelStore } from "@/store/modelStore";
import { useSetupStore } from "@/store/setupStore";

const logger = createLogger("NewJobPage");

function NewJobPageInner() {
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [saving, setSaving] = useState(false);
  const [inputMode, setInputMode] = useState<"text" | "url">("text");
  const [skipTailoring, setSkipTailoring] = useState(false);
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [coverLetterStyle, setCoverLetterStyle] = useState<CoverLetterStyleId>(
    DEFAULT_COVER_LETTER_STYLE
  );
  const [skipVerification, setSkipVerification] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const bookmarkId = searchParams.get("bookmark");

  // Use globally selected profile (no override per-job)
  const { selectedProfileId } = useProfileSelection();

  const {
    data: profile,
    isFetched,
    isFetching: profileFetching,
  } = useProfileQuery(selectedProfileId);
  const {
    data: profiles = [],
    isPending: profilesPending,
    isFetching: profilesFetching,
  } = useQuery({
    queryKey: ["profiles"],
    queryFn: getAllProfiles,
  });

  const { data: bookmarkJob } = useQuery({
    queryKey: ["job", bookmarkId],
    queryFn: () => getJobById(Number(bookmarkId)),
    enabled: !!bookmarkId,
  });

  useEffect(() => {
    if (bookmarkJob?.description && !description) {
      setDescription(bookmarkJob.description);
      setJobTitle((prev) => prev || bookmarkJob.role || "");
      try {
        const name = JSON.parse(bookmarkJob.jobDetailsJson)?.company
          ?.company_name;
        if (name) setCompany((prev) => prev || name);
      } catch {
        // No readable details: leave the company field empty.
      }
    }
    // Once per bookmark: a refetch (every return to the window) must not refill
    // a description the user has just cleared.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarkJob?.id]);

  const { activeModelPair: selectedModel } = useModelStore();
  const [currentSelectedProvider, currentSelectedModel] = selectedModel ?? [];
  const { pushToast } = useToast();

  const hasModel = !!currentSelectedModel && !!currentSelectedProvider;

  // Fill the two fields only where the user has typed nothing.
  // With a model the parse fills them in, so a guess must not override it:
  // whatever sits in the fields then was typed by the user.
  const prefill = (title?: string, companyName?: string) => {
    if (hasModel) return;
    if (title) setJobTitle((prev) => prev || title);
    if (companyName) setCompany((prev) => prev || companyName);
  };
  const guessOrder = (text: string) => {
    const guess = guessTitleAndCompany(text);
    return { title: guess.title, company: guess.company };
  };

  // No AI: save the job as typed, with a copy of the base resume to edit.
  const saveWithoutAi = async () => {
    if (!profile) return;
    setSaving(true);
    try {
      const { label: _label, ...baseResume } = profile;
      let jobId: number;
      if (bookmarkId) {
        jobId = Number(bookmarkId);
        await updateJobTitleAndCompany(
          jobId,
          jobTitle.trim() || "Untitled role",
          company.trim() || "Unknown company"
        );
        await attachGeneratedMaterials(jobId, {
          tailoredResume: baseResume,
          status: "DRAFT",
        });
      } else {
        ({ jobId } = await createJob({
          jobDetails: buildJobDetails({
            title: jobTitle,
            company,
            description,
          }),
          tailoredResume: baseResume,
          url: url.trim() || undefined,
          profileId: selectedProfileId ?? undefined,
          status: "DRAFT",
        }));
      }
      router.push(`/job/${jobId}`);
    } catch (error) {
      logger.error("Error saving job", { error });
      pushToast({ title: "Couldn't save the job", variant: "error" });
      setSaving(false);
    }
  };

  const handleFetchFromUrl = async () => {
    if (!url.trim()) return;
    setFetchingUrl(true);
    try {
      const result = await fetchJobDescriptionFromUrl(url);
      if (result.success && result.content) {
        setDescription(result.content);
        prefill(result.title, result.company);
        const guess = guessOrder(result.content);
        prefill(guess.title, guess.company);
      } else {
        pushToast({
          title: "Failed to fetch content",
          description: result.error || "Failed to fetch content from URL.",
          variant: "error",
        });
      }
    } catch (error) {
      logger.error("Error fetching URL", { error });
      pushToast({
        title: "URL fetch failed",
        description: "Error fetching URL content.",
        variant: "error",
      });
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!profile) {
      pushToast({
        title: "Profile unavailable",
        description: "Profile not loaded.",
        variant: "error",
      });
      return;
    }

    if (bookmarkId && !bookmarkJob) {
      pushToast({
        title: "Bookmark not loaded yet",
        description: "Please wait a moment and try again.",
        variant: "error",
      });
      return;
    }

    if (!currentSelectedModel || !currentSelectedProvider) {
      void saveWithoutAi();
      return;
    }

    // Runs in the background and reports progress via the notification bell
    // (runJobCreation.ts) — navigate away immediately instead of blocking
    // the page for the whole pipeline.
    startJobCreation({
      profile,
      description,
      modelOptions: {
        model: currentSelectedModel,
        provider: currentSelectedProvider,
      },
      titleOverride: (!bookmarkId && jobTitle.trim()) || undefined,
      companyOverride: (!bookmarkId && company.trim()) || undefined,
      bookmarkJob,
      bookmarkId: bookmarkId ? Number(bookmarkId) : undefined,
      // `url` is only ever populated by the URL tab, so keep it even after
      // switching to the Job Description tab to edit the fetched text —
      // the inputMode guard used to drop the source link there.
      url: url.trim() || undefined,
      profileId: selectedProfileId ?? undefined,
      skipTailoring,
      skipVerification,
      coverLetterStyle,
    });

    router.push("/");
  };

  // ── No-profile guard ──────────────────────────────────────────────────────
  // The sample profile must never be picked silently for a real job: use the
  // person's own profile, or open the first-run steps when there is none.
  const unusable =
    isFetched && (!profile || profile.label === SAMPLE_PROFILE_LABEL);
  const hasOwnProfile = profiles.some((p) => p.label !== SAMPLE_PROFILE_LABEL);
  // Decide on fresh data only: an assistant may just have created the profile.
  const checking = profileFetching || profilesFetching;
  useEffect(() => {
    if (checking || !unusable) return;
    if (!hasOwnProfile) {
      useSetupStore.getState().setOpen(true);
      router.replace("/");
    } else {
      clearProfileSelection();
    }
  }, [checking, unusable, hasOwnProfile, router]);

  // ── Loading skeleton ──────────────────────────────────────────────────────
  if (unusable || profilesPending || !profile) {
    return (
      <div className="bg-agent-bg flex min-h-screen items-center justify-center">
        <div className="border-agent-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
      </div>
    );
  }

  // ── Main page ─────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* ── Main content ── */}
      <main className="flex flex-1 items-start justify-center gap-8 px-6 py-10 lg:px-12">
        {/* ── Left column: form ── */}
        <BackButton />
        <div className="w-full max-w-2xl">
          <PageHeader
            title="Add job"
            description={
              <>Using profile: {profile?.header?.name || "Unnamed Profile"}</>
            }
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* ── Tab toggle ── */}
            <SegmentedControl
              className="w-full"
              ariaLabel="Job source"
              value={inputMode}
              onChange={setInputMode}
              options={[
                { value: "text", label: "Job Description" },
                { value: "url", label: "Fetch from URL" },
              ]}
            />

            {/* ── URL input ── */}
            {inputMode === "url" && (
              <div className="flex gap-2">
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="border-agent-outline-variant placeholder:text-agent-on-surface-variant focus:border-agent-primary focus:ring-agent-primary bg-agent-surface-lowest text-agent-on-surface flex-1 rounded-lg border px-4 py-3 text-sm focus:ring-1 focus:outline-none"
                  placeholder="https://example.com/job-posting"
                />
                <Button
                  type="button"
                  onClick={handleFetchFromUrl}
                  disabled={fetchingUrl || !url.trim()}
                >
                  {fetchingUrl ? "Fetching…" : "Fetch"}
                </Button>
              </div>
            )}

            {/* ── Title and company: pre-filled where possible, always editable ── */}
            {(!bookmarkId || !hasModel) && (
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  required={!hasModel}
                  aria-label="Job title"
                  placeholder={hasModel ? "Job title (optional)" : "Job title"}
                  className="border-agent-outline-variant placeholder:text-agent-on-surface-variant focus:border-agent-primary focus:ring-agent-primary bg-agent-surface-lowest text-agent-on-surface w-full rounded-lg border px-4 py-3 text-sm focus:ring-1 focus:outline-none"
                />
                <input
                  type="text"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  aria-label="Company"
                  placeholder={hasModel ? "Company (optional)" : "Company"}
                  className="border-agent-outline-variant placeholder:text-agent-on-surface-variant focus:border-agent-primary focus:ring-agent-primary bg-agent-surface-lowest text-agent-on-surface w-full rounded-lg border px-4 py-3 text-sm focus:ring-1 focus:outline-none"
                />
              </div>
            )}

            {/* ── Textarea ── */}
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onBlur={() => {
                const guess = guessTitleAndCompany(description);
                prefill(guess.title, guess.company);
              }}
              required
              rows={9}
              className="border-agent-outline-variant placeholder:text-agent-on-surface-variant focus:border-agent-primary focus:ring-agent-primary bg-agent-surface-lowest text-agent-on-surface w-full resize-none rounded-lg border px-4 py-3 text-sm focus:ring-1 focus:outline-none"
              placeholder="Paste the full job description here…"
            />

            {/* ── Advanced options (all AI settings) ── */}
            <div
              className={`border-agent-outline-variant rounded-xl border ${hasModel ? "" : "hidden"}`}
            >
              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="text-agent-on-surface-variant hover:text-agent-on-surface flex w-full items-center justify-between px-4 py-2.5 text-xs font-medium"
              >
                Advanced options
                <svg
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>
              {showAdvanced && (
                <div className="border-agent-outline-variant space-y-3 border-t px-4 py-3">
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={skipTailoring}
                      onChange={(e) => setSkipTailoring(e.target.checked)}
                      className="border-agent-outline-variant text-agent-primary focus:ring-agent-primary mt-0.5 h-4 w-4 shrink-0 rounded"
                    />
                    <span className="text-agent-on-surface-variant">
                      Skip AI tailoring — just copy my base profile as the
                      resume (the recruiter skim still runs, no cover letter)
                    </span>
                  </label>

                  {!skipTailoring && (
                    <>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="coverLetterStyle"
                          className="text-agent-on-surface text-sm font-medium"
                        >
                          Cover letter style
                        </label>
                        <select
                          id="coverLetterStyle"
                          value={coverLetterStyle}
                          onChange={(e) =>
                            setCoverLetterStyle(
                              e.target.value as CoverLetterStyleId
                            )
                          }
                          className="border-agent-outline-variant focus:border-agent-primary focus:ring-agent-primary bg-agent-surface-lowest text-agent-on-surface w-full rounded-lg border px-4 py-3 text-sm focus:ring-1 focus:outline-none"
                        >
                          {Object.entries(COVER_LETTER_STYLES).map(
                            ([id, style]) => (
                              <option key={id} value={id}>
                                {style.label}
                              </option>
                            )
                          )}
                        </select>
                        <p className="text-agent-on-surface-variant text-xs">
                          {COVER_LETTER_STYLES[coverLetterStyle].description}
                        </p>
                      </div>

                      <label className="flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={skipVerification}
                          onChange={(e) =>
                            setSkipVerification(e.target.checked)
                          }
                          className="border-agent-outline-variant text-agent-primary focus:ring-agent-primary mt-0.5 h-4 w-4 shrink-0 rounded"
                        />
                        <span className="text-agent-on-surface-variant">
                          Skip verification — use faster, unverified generation
                          (fewer AI calls, no fact-check pass). Leave unchecked
                          to fact-check the tailored resume against your base
                          profile and correct unsupported claims.
                        </span>
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* ── Submit button ── */}
            <Button
              type="submit"
              size="lg"
              disabled={!description.trim() || saving}
              className="w-full"
            >
              {hasModel ? "Analyze & Start" : saving ? "Saving…" : "Save job"}
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                />
              </svg>
            </Button>
            {!hasModel && (
              <div className="space-y-1">
                <p className="text-agent-on-surface-variant text-xs">
                  Saved with a copy of your base resume, which you can edit by
                  hand. Tailoring it to this job needs AI.
                </p>
                <ModelSelector
                  needsAiLabel="Or let your assistant do both."
                  askAssistant="Add this job posting to Udaan and tailor my resume for it"
                />
              </div>
            )}
          </form>
        </div>

        {/* ── Right column: model ── */}
        {hasModel && (
          <div className="hidden w-72 shrink-0 space-y-4 lg:block">
            <ModelSelector />
          </div>
        )}
      </main>
    </div>
  );
}

export default function NewJobPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-agent-bg flex min-h-screen items-center justify-center">
          <div className="border-agent-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
        </div>
      }
    >
      <NewJobPageInner />
    </Suspense>
  );
}
