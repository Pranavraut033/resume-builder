/**
 * Hand-off between the copy-paste ("manual") LLM provider and the dialog
 * that shows its prompt. The provider awaits `request()`; the dialog
 * (`ManualBridgeDialog`) renders `pending` and resolves it with the pasted
 * answer, or rejects on Cancel.
 */
import { create } from "zustand";

export interface ManualBridgeRequest {
  id: number;
  title: string;
  prompt: string;
  /** Why the previous paste was rejected, shown inline on a retry. */
  error?: string;
  /** The previous paste, kept so the user can fix it instead of re-pasting. */
  previousAnswer?: string;
  resolve: (answer: string) => void;
  reject: (reason: Error) => void;
}

interface ManualBridgeState {
  /** Requests in arrival order; the dialog shows the first. A queue because
   * some flows ask in parallel (resume + cover letter, `llmService.ts`). */
  queue: ManualBridgeRequest[];
  request: (
    req: Omit<ManualBridgeRequest, "id" | "resolve" | "reject">
  ) => Promise<string>;
}

let nextId = 0;

export const useManualBridgeStore = create<ManualBridgeState>((set) => ({
  queue: [],
  request: (req) =>
    new Promise<string>((resolve, reject) => {
      const entry: ManualBridgeRequest = {
        ...req,
        id: ++nextId,
        resolve: (answer) => {
          set((s) => ({ queue: s.queue.filter((e) => e !== entry) }));
          resolve(answer);
        },
        reject: (reason) => {
          set((s) => ({ queue: s.queue.filter((e) => e !== entry) }));
          reject(reason);
        },
      };
      set((s) => ({ queue: [...s.queue, entry] }));
    }),
}));
