"use client";

import { useEffect, useRef, useState } from "react";

import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { setAiConsentHandler } from "@/lib/llm/aiConsent";
import { PROVIDER_INFO } from "@/lib/llm/providerMetaInfo";
import { ProviderType } from "@/types/llm";

/** The question `ensureAiConsent` asks. Mounted once in the app shell. */
export function AiConsentGate() {
  const [provider, setProvider] = useState<string | null>(null);
  const answers = useRef<((yes: boolean) => void)[]>([]);

  useEffect(() => {
    setAiConsentHandler(
      (name) =>
        new Promise<boolean>((resolve) => {
          answers.current.push(resolve);
          setProvider(name);
        })
    );
    return () => setAiConsentHandler(null);
  }, []);

  // ponytail: calls that run side by side share one answer.
  const settle = (yes: boolean) => {
    setProvider(null);
    answers.current.splice(0).forEach((resolve) => resolve(yes));
  };

  const name =
    PROVIDER_INFO[provider as ProviderType]?.name ?? "your AI provider";

  return (
    <ConfirmDialog
      isOpen={provider !== null}
      title={`Send your data to ${name}?`}
      message={`To do this, Udaan sends your resume and the job description to ${name}, using your API key. ${name}'s own privacy terms apply to what it receives.`}
      confirmLabel="Allow"
      cancelLabel="Don't allow"
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );
}
