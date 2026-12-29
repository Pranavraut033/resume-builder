/**
 * App Store rule 5.1.2(i): ask before personal data goes to a third-party AI.
 * Asked once per provider, store build only. Ollama runs on this computer.
 */
import { IS_APPSTORE } from "@/lib/distribution";

type Ask = (provider: string) => Promise<boolean>;

let ask: Ask | null = null;

export function setAiConsentHandler(handler: Ask | null): void {
  ask = handler;
}

export async function ensureAiConsent(
  provider: string,
  required: boolean = IS_APPSTORE
): Promise<void> {
  if (!required || provider === "ollama") return;
  const key = `ai.consent.${provider}`;
  if (localStorage.getItem(key)) return;
  // No prompt mounted counts as "no": nothing is sent without a yes.
  if (!(await ask?.(provider))) {
    throw new Error("Nothing was sent: you didn't allow this AI provider.");
  }
  localStorage.setItem(key, "1");
}
