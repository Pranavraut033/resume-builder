import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { useModelStore } from "@/store/modelStore";

import { ChatPanel } from "./ChatPanel";

vi.mock("@/contexts/JobPageContext", () => ({
  useJobPageContext: () => ({ chatSnapPosition: "right" }),
}));
vi.mock("./ChatContext", () => ({
  useChatContext: () => ({
    defaultView: "chat",
    messages: [],
    isLoading: false,
    isProviderReady: false,
    providerError: null,
    input: "",
    atsAnalysis: null,
  }),
}));
vi.mock("./ChatMessage", () => ({ ChatMessageItem: () => null }));
vi.mock("../job/DeepAnalysisPanel", () => ({ default: () => null }));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

it("asks for an AI instead of claiming to initialize when none is picked", () => {
  useModelStore.setState({
    modelsByProvider: {},
    activeModelPair: null,
  } as never);
  render(<ChatPanel />);
  expect(screen.getByRole("link", { name: "Connect your AI" })).toBeTruthy();
  expect(screen.queryByText(/Initializing model/)).toBeNull();
});

it("still shows initializing while a picked model connects", () => {
  useModelStore.setState({
    modelsByProvider: { openai: ["gpt-4o"] },
    activeModelPair: ["openai", "gpt-4o"],
  } as never);
  render(<ChatPanel />);
  expect(screen.getByText(/Initializing model/)).toBeTruthy();
});
