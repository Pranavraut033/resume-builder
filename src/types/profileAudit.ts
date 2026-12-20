import z from "zod";

// What the `audit_profile` prompt returns: findings only code cannot see
// (vague wording, duties without outcomes, unbacked skills). Deterministic
// findings come from src/lib/profile/auditProfile.ts and are merged in by
// guardProfileAudit.
//
// `question` / `suggestion` are `.nullable().default(null)`: a host may leave
// them out, and strict-schema providers still see them as required.

export const ProfileAuditAiFindingSchema = z.object({
  // JSON Pointer of the field, verbatim from the profile's path lines.
  path: z.string(),
  severity: z.enum(["error", "warning", "info"]),
  title: z.string(),
  detail: z.string(),
  // Asked when information is missing. Never answered by the model.
  question: z.string().nullable().default(null),
  // May only reword what is already at `path`.
  suggestion: z.string().nullable().default(null),
});

export const ProfileAuditSchema = z.object({
  findings: z.array(ProfileAuditAiFindingSchema).max(12),
});

export type ProfileAuditAiFinding = z.infer<typeof ProfileAuditAiFindingSchema>;
export type ProfileAuditJSON = z.infer<typeof ProfileAuditSchema>;

/** A finding after the guard: from code or from the model, in one shape. */
export interface MergedProfileFinding {
  path: string;
  severity: "error" | "warning" | "info";
  title: string;
  detail: string;
  source: "code" | "ai";
  question?: string;
  suggestion?: string;
  market?: "de";
}
