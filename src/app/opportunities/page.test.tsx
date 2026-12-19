import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { getJobListings, setListingHidden } from "@/actions/emailSync";

import OpportunitiesPage from "./page";

vi.mock("@/actions/emailSync", () => ({
  getJobListings: vi.fn(),
  setListingHidden: vi.fn().mockResolvedValue({}),
}));
vi.mock("@/hooks/useEmailSync", () => ({
  useEmailSync: () => ({ isConnected: true, isStatusLoading: false }),
}));
vi.mock("@/hooks/useProfileSelection", () => ({
  useProfileSelection: () => ({ selectedProfileId: null }),
}));
vi.mock("@/components/ui/ToastProvider", () => ({
  useToast: () => ({ pushToast: vi.fn() }),
}));
vi.mock("@/components/ModelSelector", () => ({ ModelSelector: () => null }));
vi.mock("@/components/emails/EmailSyncButton", () => ({
  EmailSyncButton: () => null,
}));

it("counts and searches every listing while rendering a page at a time", async () => {
  // The last (oldest) row is dismissed, well past the old 300-row cap.
  vi.mocked(getJobListings).mockResolvedValue(
    Array.from({ length: 450 }, (_, i) => ({
      id: i,
      createdAt: new Date(),
      title: `Role ${i}`,
      companyName: "Acme",
      location: "Berlin",
      url: `https://example.com/${i}`,
      source: "linkedin",
      postedText: "today",
      firstSeenAt: new Date(),
      hiddenAt: i === 449 ? new Date() : null,
      jobEmailId: 1,
      savedJobId: i >= 448 ? i : null,
    }))
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OpportunitiesPage />
    </QueryClientProvider>
  );

  await screen.findByText("450 from your job alerts · 2 saved");
  expect(screen.getAllByRole("article")).toHaveLength(100);

  fireEvent.click(screen.getByRole("button", { name: /show more/i }));
  expect(screen.getAllByRole("article")).toHaveLength(200);

  // Changing a filter goes back to the first page.
  fireEvent.click(screen.getByRole("button", { name: "Show dismissed" }));
  expect(screen.getAllByRole("article")).toHaveLength(100);

  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Role 449" },
  });
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: /show more/i })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Restore" }));
  await vi.waitFor(() =>
    expect(setListingHidden).toHaveBeenCalledWith(449, false)
  );
}, 20_000); // renders 450 rows; the 5s default flakes under a full parallel run
