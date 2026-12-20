import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewDrawer } from "@/components/job-v2/ReviewDrawer";

const mockUseFitCheck = vi.fn();
const mockAnalyze = vi.fn();

vi.mock("@/hooks/useFitCheck", () => ({
  default: (...args: unknown[]) => mockUseFitCheck(...args),
}));

vi.mock("@/components/ModelSelector", () => ({
  ModelSelector: () => <div>model selector</div>,
}));

vi.mock("@/components/job/DeepAnalysisPanel", () => ({
  DeepAnalysisPanel: ({ runSignal }: { runSignal?: number }) => (
    <div>document findings panel run {runSignal}</div>
  ),
}));

vi.mock("@/store/modelStore", () => ({
  useModelStore: () => ["openai", "gpt-4o"],
}));

vi.mock("@/contexts/JobPageContext", () => ({
  useJobPageContext: () => ({
    resume: {},
    customization: {},
    job: {
      details: {
        readerPersona: {
          role: "hr_screener",
          seniority: "",
          scansFor: [],
          putOffBy: [],
          tone: "formal",
          language: "de",
          evidence: [],
        },
      },
    },
    fitCheck: null,
    setFitCheck: vi.fn(),
    saveToDb: vi.fn(),
  }),
}));

const mockBuildPdf = vi.fn();
vi.mock("@/lib/pdfExport", () => ({
  buildResumePdfBlob: (...args: unknown[]) => mockBuildPdf(...args),
}));

vi.mock("@/lib/pdf/renderedView", () => ({
  describeRenderedPdf: vi.fn(),
}));

describe("ReviewDrawer", () => {
  beforeEach(() => {
    mockAnalyze.mockReset();
    mockBuildPdf.mockReset();
    // Rendering fails: the review must still run, without the PDF.
    mockBuildPdf.mockRejectedValue(new Error("no pdf"));
  });

  it("keeps the mistakes section when the fit check fails, and says what failed", () => {
    mockUseFitCheck.mockReturnValue({
      mutate: mockAnalyze,
      status: "error",
      error: new Error("Provider openai not available"),
    });

    render(<ReviewDrawer open onClose={vi.fn()} onChangeReader={vi.fn()} />);

    expect(screen.getByText("First impression")).toBeDefined();
    expect(screen.getByText("Mistakes")).toBeDefined();
    expect(screen.getByText("Provider openai not available")).toBeDefined();
    expect(screen.getByText(/document findings panel/)).toBeDefined();
  });

  it("shows the reader in plain words and opens Details from 'change'", () => {
    mockUseFitCheck.mockReturnValue({
      mutate: mockAnalyze,
      status: "idle",
      error: null,
    });
    const onChangeReader = vi.fn();

    render(
      <ReviewDrawer open onClose={vi.fn()} onChangeReader={onChangeReader} />
    );

    expect(
      screen.getByText(/Read as: an HR screener, formal German ad/)
    ).toBeDefined();
    fireEvent.click(screen.getByText("change"));
    expect(onChangeReader).toHaveBeenCalled();
  });

  it("Run review runs fit without the PDF when it can't be built, then starts the document check", async () => {
    mockAnalyze.mockImplementation(
      (_args: unknown, options: { onSettled: () => void }) =>
        options.onSettled()
    );
    mockUseFitCheck.mockReturnValue({
      mutate: mockAnalyze,
      status: "idle",
      error: null,
    });

    render(<ReviewDrawer open onClose={vi.fn()} onChangeReader={vi.fn()} />);
    fireEvent.click(screen.getByText("Run review"));

    expect(
      await screen.findByText("document findings panel run 1")
    ).toBeDefined();
    expect(mockAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ rendered: null }),
      expect.anything()
    );
  });
});
