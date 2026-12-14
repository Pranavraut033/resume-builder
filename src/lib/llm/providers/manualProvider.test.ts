import { describe, expect, it } from "vitest";
import { z } from "zod";

import { useManualBridgeStore } from "@/store/manualBridgeStore";

import { ManualProvider } from "./manualProvider";

const schema = z.object({ title: z.string() });
const prompt = {
  purpose: "t",
  systemPrompt: "s",
  userPrompt: "u",
  estimatedTokens: 0,
};

/** Answers the next pending request (after the provider has asked). */
async function answerNext(
  fn: (
    p: NonNullable<
      ReturnType<typeof useManualBridgeStore.getState>["queue"][number]
    >
  ) => void
) {
  await new Promise((r) => setTimeout(r, 0));
  const pending = useManualBridgeStore.getState().queue[0];
  if (!pending) throw new Error("no pending request");
  fn(pending);
  return pending;
}

describe("ManualProvider.runStructuredLLM", () => {
  it("queues parallel requests instead of dropping one", async () => {
    const p = new ManualProvider();
    const a = p.runStructuredLLM(prompt, {} as never, schema, "a");
    const b = p.runStructuredLLM(prompt, {} as never, schema, "b");
    await answerNext((r) => r.resolve('{"title":"A"}'));
    await answerNext((r) => r.resolve('{"title":"B"}'));
    await expect(Promise.all([a, b])).resolves.toMatchObject([
      { result: { title: "A" } },
      { result: { title: "B" } },
    ]);
  });

  it("accepts a fenced JSON answer", async () => {
    const run = new ManualProvider().runStructuredLLM(
      prompt,
      {} as never,
      schema,
      "parse_job"
    );
    const req = await answerNext((p) =>
      p.resolve('Sure!\n```json\n{"title":"Dev"}\n```')
    );
    expect(req.prompt).toContain("JSON Schema");
    await expect(run).resolves.toMatchObject({ result: { title: "Dev" } });
  });

  it("re-asks with the error after a bad paste", async () => {
    const run = new ManualProvider().runStructuredLLM(
      prompt,
      {} as never,
      schema,
      "parse_job"
    );
    await answerNext((p) => p.resolve('{"nope":1}'));
    const retry = await answerNext((p) => p.resolve('{"title":"X"}'));
    expect(retry.error).toMatch(/title/);
    expect(retry.previousAnswer).toBe('{"nope":1}');
    await expect(run).resolves.toMatchObject({ result: { title: "X" } });
  });

  it("cancel throws AbortError", async () => {
    const run = new ManualProvider().runStructuredLLM(
      prompt,
      {} as never,
      schema,
      "parse_job"
    );
    await answerNext((p) => p.reject(new Error("Cancelled")));
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
  });
});
