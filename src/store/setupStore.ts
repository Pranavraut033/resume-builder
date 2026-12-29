import { create } from "zustand";

/** One thing per screen; "intro" asks for nothing. */
export type SetupScreen =
  | "intro"
  | "connect"
  | "browser"
  | "agent"
  | "resume"
  | "send";
/** A chat that reaches Udaan from the browser, through the private link. */
export type BrowserChat = "chatgpt" | "gemini" | "claude" | "other";

/**
 * The first-run modal: whether it is open, and what would be lost when it
 * closes. In memory only; the saved resume lives in the database.
 */
interface SetupStore {
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
  /** Screen the user went to; null follows what is already done. */
  at: SetupScreen | null;
  setAt: (at: SetupScreen | null) => void;
  /** Resume text typed but not saved yet. */
  draft: string;
  setDraft: (draft: string) => void;
  /** Connected without a one-click button. */
  otherWay: "browser" | "agent" | null;
  setOtherWay: (otherWay: SetupStore["otherWay"]) => void;
  chat: BrowserChat | null;
  setChat: (chat: BrowserChat | null) => void;
  /** Setup finished or stopped: close, and forget the typed text. */
  reset: () => void;
}

const EMPTY = {
  isOpen: false,
  at: null,
  draft: "",
  otherWay: null,
  chat: null,
};

export const useSetupStore = create<SetupStore>()((set) => ({
  ...EMPTY,
  setOpen: (isOpen) => set({ isOpen }),
  setAt: (at) => set({ at }),
  setDraft: (draft) => set({ draft }),
  setOtherWay: (otherWay) => set({ otherWay }),
  setChat: (chat) => set({ chat }),
  reset: () => set(EMPTY),
}));
