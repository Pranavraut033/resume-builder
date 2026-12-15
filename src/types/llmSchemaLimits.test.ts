import { describe, expect, it } from "vitest";
import { z } from "zod";

import { TailorPatchSchema } from "@/lib/resume/tailorPatch";
import { JobExtractionSchema } from "@/types/jobExtraction";

/**
 * Anthropic rejects a constrained output schema with more than 16 union-typed
 * or 24 optional parameters, with a 400 that only shows up in a live call. A
 * schema over the limit falls back to being pasted into the prompt, which
 * costs tokens and loses the guarantee.
 */
describe("schemas stay within Anthropic's structured-output limits", () => {
  it.each([
    ["JobExtractionSchema", JobExtractionSchema],
    ["TailorPatchSchema", TailorPatchSchema],
  ])("%s", (_name, schema) => {
    let unions = 0;
    let optionals = 0;
    const walk = (node: unknown): void => {
      if (!node || typeof node !== "object") return;
      const { anyOf, type, properties, required } = node as {
        anyOf?: unknown;
        type?: unknown;
        properties?: object;
        required?: string[];
      };
      if (Array.isArray(anyOf) || Array.isArray(type)) unions++;
      if (properties) {
        optionals += Object.keys(properties).length - (required?.length ?? 0);
      }
      Object.values(node).forEach(walk);
    };
    walk(z.toJSONSchema(schema));

    expect(unions).toBeGreaterThan(0);
    expect(unions).toBeLessThanOrEqual(16);
    expect(optionals).toBeLessThanOrEqual(24);
  });
});
