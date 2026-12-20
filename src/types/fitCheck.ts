import z from "zod";

import { JobDetailsJSON, ResumeJSON } from "./resume";

// Mirrors src/types/documentAnalysis.ts's shape (a single Zod schema + a
// plain prompt-input interface). The fit check is the reader's honest
// 30-second first impression of the rendered PDF, as one paragraph, plus a
// coarse level that Jobs/Bookmarks/Documents filter and sort by.
//
// `v: z.literal(3)`: a stored blob from an older shape simply fails to
// parse, and the caller re-runs the check rather than the schema trying to
// paper over a shape it no longer understands.

export const FitLevelSchema = z.enum([
  "strong",
  "stretch",
  "reach",
  "mismatch",
]);

export type FitLevel = z.infer<typeof FitLevelSchema>;

export const FitCheckSchema = z.object({
  v: z.literal(3),
  fit_level: FitLevelSchema,
  // One paragraph (3-5 sentences), first person, as the reader.
  first_impression: z.string().min(1),
});

export type FitCheckJSON = z.infer<typeof FitCheckSchema>;

export interface FitCheckPromptInput {
  resume: ResumeJSON;
  jobDetails: JobDetailsJSON;
}
