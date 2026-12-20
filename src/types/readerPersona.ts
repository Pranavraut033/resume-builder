import { z } from "zod";

/** Who most likely reads the application, guessed from the posting alone. */
export const READER_ROLES = [
  "agency_recruiter",
  "hr_screener",
  "hiring_manager",
  "founder",
  "unknown",
] as const;

export const ReaderPersonaSchema = z.object({
  role: z.enum(READER_ROLES),
  seniority: z
    .string()
    .describe('e.g. "senior engineer who will be the manager"'),
  scansFor: z.array(z.string()).max(6),
  putOffBy: z.array(z.string()).max(6),
  tone: z.enum(["formal", "neutral", "casual"]),
  language: z
    .enum(["de", "en"])
    .optional()
    .describe(
      "The language the posting is written in. Left out when nobody knows (a reader the user set by hand)."
    ),
  evidence: z
    .array(z.string())
    .max(4)
    .describe("Short quotes from the posting that the guess rests on"),
});

export type ReaderPersona = z.infer<typeof ReaderPersonaSchema>;
export type ReaderRole = ReaderPersona["role"];
