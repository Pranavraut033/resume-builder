import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useSetupStore } from "@/store/setupStore";

import { ConnectPanel } from "./ConnectPanel";

const server = vi.hoisted(() => ({
  connectClaudeDesktop: vi.fn(async () => {}),
  connectCodex: vi.fn(async () => true),
  getMcpTunnelStatus: vi.fn(async (): Promise<string | null> => null),
  startMcpTunnel: vi.fn(async () => "https://x.trycloudflare.com/mcp/new"),
  stopMcpTunnel: vi.fn(async () => {}),
  newMcpTunnelLink: vi.fn(async () => {}),
}));
vi.mock("@/lib/mcpServer", () => server);
const openExternalUrl = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/externalLink", () => ({ openExternalUrl }));
vi.mock("@/components/ui/ToastProvider", () => ({
  useToast: () => ({ pushToast: vi.fn() }),
}));

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ConnectPanel />
    </QueryClientProvider>
  );

describe("ConnectPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    server.getMcpTunnelStatus.mockResolvedValue(null);
    useSetupStore.getState().reset();
  });

  it("asks first, then tells the user to restart the app", async () => {
    show();
    expect(screen.queryByText(/Not now/)).toBeNull();
    fireEvent.click(screen.getByText("Claude Desktop"));
    fireEvent.click(screen.getByText("Cancel"));
    expect(server.connectClaudeDesktop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Claude Desktop"));
    fireEvent.click(screen.getByText("Allow"));
    await screen.findByText(/Quit Claude Desktop completely/);
  });

  it("turns off a running private link", async () => {
    server.getMcpTunnelStatus.mockResolvedValue("https://x/mcp/old");
    show();
    fireEvent.click(await screen.findByText("Turn off"));
    await waitFor(() =>
      expect(screen.queryByText("Your private link is on")).toBeNull()
    );
    expect(server.stopMcpTunnel).toHaveBeenCalledOnce();
  });

  it("opens Gemini with the link filled in, even without a clipboard", async () => {
    show();
    fireEvent.click(screen.getByText("A chat in my browser"));
    fireEvent.click(screen.getByText("Gemini"));
    fireEvent.click(await screen.findByText("Open Gemini with your link"));
    await waitFor(() =>
      expect(openExternalUrl).toHaveBeenCalledWith(
        "https://gemini.google.com/customize/connectors?mcp_url=https%3A%2F%2Fx.trycloudflare.com%2Fmcp%2Fnew"
      )
    );
  });

  it("walks through a browser chat without touching a setup under way", async () => {
    useSetupStore.getState().setChat("gemini");
    show();
    fireEvent.click(screen.getByText("A chat in my browser"));
    fireEvent.click(screen.getByText("ChatGPT"));
    screen.getByAltText(/ChatGPT's form/);
    fireEvent.click(await screen.findByText("I've added it"));
    screen.getByText(/Start a new chat in ChatGPT/);
    expect(useSetupStore.getState().chat).toBe("gemini");
  });
});
