import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { getAllTrackedEmails } from "@/actions/emailSync";

import EmailsPage from "./page";

vi.mock("@/actions/emailSync", () => ({ getAllTrackedEmails: vi.fn() }));
vi.mock("@/actions/job", () => ({
  getAllJob: vi.fn().mockResolvedValue([]),
  updateJobStatus: vi.fn(),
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
vi.mock("@/components/home/StatusControls", () => ({
  StatusSelector: () => null,
}));
vi.mock("@/components/emails/EmailCard", () => ({
  EmailCard: ({ email }: { email: { subject: string } }) => (
    <article>{email.subject}</article>
  ),
}));

it("counts and searches every email while rendering a page at a time", async () => {
  // 60 linked to a job, 240 unlinked; only the oldest needs action.
  vi.mocked(getAllTrackedEmails).mockResolvedValue(
    Array.from({ length: 300 }, (_, i) => ({
      id: i,
      subject: `Subject ${i}`,
      sender: "hr@acme.com",
      snippet: "",
      receivedAt: new Date(),
      hiddenAt: null,
      actionRequired: i === 299,
      jobId: i < 60 ? 1 : null,
      job:
        i < 60
          ? { id: 1, role: "Engineer", status: "APPLIED", company: null }
          : null,
    })) as never
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EmailsPage />
    </QueryClientProvider>
  );

  await screen.findByText(/1 need action/);
  expect(screen.getAllByRole("article")).toHaveLength(100);
  fireEvent.click(screen.getByRole("button", { name: /show more/i }));
  expect(screen.getAllByRole("article")).toHaveLength(200);

  // Changing a filter goes back to the first page and reaches the oldest row.
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "Subject 299" } });
  expect(screen.getAllByRole("article")).toHaveLength(1);
  fireEvent.change(search, { target: { value: "" } });
  expect(screen.getAllByRole("article")).toHaveLength(100);

  // Grouped: the page spans groups, but group counts stay the real totals.
  fireEvent.click(screen.getByRole("button", { name: /group by job/i }));
  expect(screen.getAllByRole("article")).toHaveLength(100);
  expect(screen.getByText("60")).toBeInTheDocument();
  expect(screen.getByText("240")).toBeInTheDocument();
});
