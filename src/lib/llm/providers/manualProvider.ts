/**
 * Copy-paste provider — for people whose AI is a chat subscription in a
 * browser (ChatGPT, Claude, Gemini web) and who have no API key. No network
 * call: the prompt is shown in `ManualBridgeDialog`, the user runs it in
 * their own chat and pastes the answer back, and the usual zod validation
 * runs on it. Every in-app flow works unchanged because this is just
 * another `LLMProvider`.
 */
import {
  AbortError,
  LLMProvider,
  type LLMGenerationOptions,
  type LLMResult,
  type LLMStreamEvent,
  type LLMUsageInfo,
  type PromptMessage,
  type StructureResult,
  contentToText,
} from "@pranavraut033/llm-core";
import { z, type ZodTypeAny } from "zod";

import { useManualBridgeStore } from "@/store/manualBridgeStore";

import type { ResolvedPrompt } from "@pranavraut033/llm-core/prompts";

declare module "@pranavraut033/llm-core" {
  interface ProviderIdRegistry {
    manual: true;
  }
}

export const MANUAL_MODEL = "chat";

const zeroUsage = (purpose: string): LLMUsageInfo => ({
  promptTokens: 0,
  completionTokens: 0,
  provider: "manual",
  model: MANUAL_MODEL,
  purpose,
});

function messagesToText(messages: PromptMessage[]): string {
  return messages
    .map((m) =>
      m.role === "system"
        ? `Instructions:\n${contentToText(m.content)}`
        : contentToText(m.content)
    )
    .join("\n\n");
}

/** "JobDetailsSchema" / "parse_job" → "Job details" / "Parse job". */
const humanize = (name: string) =>
  name
    .replace(/Schema$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());

/** Pulls the JSON out of a chat answer: tolerates ```json fences and prose
 * around a single top-level object/array. */
export function extractJson(answer: string): unknown {
  const fenced = answer.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const text = (fenced ? fenced[1] : answer).trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.search(/[[{]/);
    const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (start === -1 || end <= start)
      throw new Error("No JSON found in the answer");
    return JSON.parse(text.slice(start, end + 1));
  }
}

async function ask(
  title: string,
  prompt: string,
  error?: string,
  previousAnswer?: string
): Promise<string> {
  try {
    return await useManualBridgeStore
      .getState()
      .request({ title, prompt, error, previousAnswer });
  } catch (e) {
    throw new AbortError((e as Error).message || "Cancelled", {
      provider: "manual",
    });
  }
}

export class ManualProvider extends LLMProvider {
  get providerType() {
    return "manual" as const;
  }
  get streamSupported() {
    return false;
  }

  async fetchModels(): Promise<string[]> {
    return [MANUAL_MODEL];
  }

  async validateConnection() {
    return { success: true, message: "Copy-paste mode — no connection needed" };
  }

  runLLM(
    messages: PromptMessage[],
    options: LLMGenerationOptions & { stream: true }
  ): AsyncGenerator<LLMStreamEvent>;
  runLLM(
    messages: PromptMessage[],
    options: LLMGenerationOptions & { stream?: false; onUsage?: never }
  ): Promise<LLMResult<string>>;
  runLLM(
    messages: PromptMessage[],
    options: LLMGenerationOptions
  ): Promise<LLMResult<string>> | AsyncGenerator<LLMStreamEvent>;
  runLLM(
    messages: PromptMessage[],
    options: LLMGenerationOptions
  ): Promise<LLMResult<string>> | AsyncGenerator<LLMStreamEvent> {
    const purpose = "generate_text";
    const run = () => ask("Answer in your chat app", messagesToText(messages));
    if (options.stream) {
      return (async function* () {
        yield { type: "text" as const, delta: await run() };
        yield { type: "done" as const };
      })();
    }
    return run().then((result) => ({ result, usage: zeroUsage(purpose) }));
  }

  async runStructuredLLM<TSchema extends ZodTypeAny>(
    template: ResolvedPrompt,
    _options: LLMGenerationOptions,
    zodSchema: TSchema,
    schemaName: string
  ): Promise<StructureResult<TSchema>> {
    const prompt =
      messagesToText(this.toPromptMessages(template)) +
      "\n\nReply with ONLY a JSON object (no other text) matching this JSON Schema:\n" +
      JSON.stringify(z.toJSONSchema(zodSchema));
    const title = humanize(schemaName || template.purpose);

    let error: string | undefined;
    let previous: string | undefined;
    for (;;) {
      const answer = await ask(title, prompt, error, previous);
      try {
        const parsed = zodSchema.safeParse(extractJson(answer));
        if (parsed.success) {
          return { result: parsed.data, usage: zeroUsage(template.purpose) };
        }
        error = `The answer doesn't match the expected format: ${parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("; ")}`;
      } catch (e) {
        error = `Couldn't read JSON from the answer: ${(e as Error).message}`;
      }
      previous = answer;
    }
  }
}

LLMProvider.register(
  "manual",
  {
    name: "Any chat app (copy-paste)",
    requiresAuth: false,
    description:
      "Use ChatGPT, Claude or Gemini in your browser — copy the prompt, paste the answer back. No API key.",
  },
  () => new ManualProvider()
);
