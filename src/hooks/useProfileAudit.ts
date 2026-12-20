import { useMutation } from "@tanstack/react-query";

import LLMService from "@/lib/llm/llmService";
import { useModelStore } from "@/store/modelStore";
import { LLMResult } from "@/types/llm";
import { ProfileAuditJSON } from "@/types/profileAudit";
import { ResumeJSON } from "@/types/resume";

type Args = {
  resume: ResumeJSON;
  // What code already found, one line each (findingsToPromptLines).
  profileFindings: string;
};

/**
 * "What is vague or unsupported in my base profile?" — see
 * domainOps.auditProfileWording. The caller runs `guardAiFindings` on the
 * result before showing it.
 */
function useProfileAudit(
  options?: Omit<
    Parameters<typeof useMutation<LLMResult<ProfileAuditJSON>, Error, Args>>[0],
    "mutationFn"
  >
) {
  const activeModelPair = useModelStore((state) => state.activeModelPair);

  return useMutation<LLMResult<ProfileAuditJSON>, Error, Args>({
    mutationFn: (data: Args): Promise<LLMResult<ProfileAuditJSON>> => {
      if (!activeModelPair) {
        return Promise.reject(new Error("No model selected"));
      }
      return LLMService.auditProfile(data.resume, data.profileFindings, {
        provider: activeModelPair[0],
        model: activeModelPair[1],
      });
    },
    ...options,
  });
}

export default useProfileAudit;
