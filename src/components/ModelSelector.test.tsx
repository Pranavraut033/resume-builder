import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { ModelSelector } from "@/components/ModelSelector";
import { useModelStore } from "@/store/modelStore";

function seed(
  emailModelPair: [string, string] | null = null,
  hidden: string[] = []
) {
  useModelStore.setState({
    modelsByProvider: { openai: ["gpt-4o", "gpt-4o-mini", "o3"] },
    hiddenModelsByProvider: { openai: hidden },
    activeModelPair: ["openai", "gpt-4o"],
    emailModelPair,
  } as never);
}

describe("ModelSelector scope", () => {
  beforeEach(() => seed());

  it('scope="email" picks the email model and leaves the primary alone', () => {
    render(<ModelSelector scope="email" variant="compact" />);
    // Nothing chosen yet: shows the inherited primary model.
    expect(screen.getByText(/Email AI:/).textContent).toContain(
      "openai - gpt-4o (primary)"
    );

    fireEvent.click(screen.getByRole("button", { name: /Email AI:/ }));
    fireEvent.mouseDown(screen.getByRole("option", { name: "gpt-4o-mini" }));

    const state = useModelStore.getState();
    expect(state.emailModelPair).toEqual(["openai", "gpt-4o-mini"]);
    expect(state.activeModelPair).toEqual(["openai", "gpt-4o"]);
  });

  it('"Use primary model" clears the dedicated email model', () => {
    seed(["openai", "gpt-4o-mini"]);
    render(<ModelSelector scope="email" variant="compact" />);

    fireEvent.click(screen.getByRole("button", { name: /Email AI:/ }));
    fireEvent.click(screen.getByRole("button", { name: "Use primary model" }));

    expect(useModelStore.getState().emailModelPair).toBeNull();
    expect(useModelStore.getState().activeModelPair).toEqual([
      "openai",
      "gpt-4o",
    ]);
  });

  it("default scope still sets the primary model and never the email one", () => {
    render(<ModelSelector variant="compact" />);

    fireEvent.click(screen.getByRole("button", { name: /openai - gpt-4o/ }));
    // Control for the test below: the primary scope does show these options.
    expect(screen.getByText(/Advanced options/)).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("option", { name: "gpt-4o-mini" }));

    const state = useModelStore.getState();
    expect(state.activeModelPair).toEqual(["openai", "gpt-4o-mini"]);
    expect(state.emailModelPair).toBeNull();
  });

  it("does not offer reasoning/temperature options for the email model", () => {
    render(<ModelSelector scope="email" variant="compact" />);
    fireEvent.click(screen.getByRole("button", { name: /Email AI:/ }));
    expect(screen.queryByText(/Advanced options/)).toBeNull();
  });

  it("lists every fetched model except the hidden ones", () => {
    seed(null, ["o3"]);
    render(<ModelSelector variant="compact" />);
    fireEvent.click(screen.getByRole("button", { name: /openai - gpt-4o/ }));
    expect(screen.getByRole("option", { name: "gpt-4o-mini" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "o3" })).toBeNull();
  });

  it("search matches every word in any order, across provider and model", () => {
    render(<ModelSelector variant="compact" />);
    fireEvent.click(screen.getByRole("button", { name: /openai - gpt-4o/ }));
    const search = screen.getByRole("combobox", { name: "Search models" });

    fireEvent.change(search, { target: { value: "mini openai" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "gpt-4o-mini",
    ]);

    // Picking keeps the search text, so the box and the filtered list agree.
    fireEvent.mouseDown(screen.getByRole("option"));
    expect(useModelStore.getState().activeModelPair?.[1]).toBe("gpt-4o-mini");
    expect((search as HTMLInputElement).value).toBe("mini openai");
    expect(screen.getAllByRole("option")).toHaveLength(1);

    fireEvent.change(search, { target: { value: "nope" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText(/No models match/)).toBeTruthy();
  });
});

describe("ModelSelector with no AI connected", () => {
  it.each(["compact", "note"] as const)(
    "%s links to the connect page",
    (variant) => {
      useModelStore.setState({
        modelsByProvider: {},
        hiddenModelsByProvider: {},
        activeModelPair: null,
        emailModelPair: null,
      } as never);
      render(<ModelSelector variant={variant} />);
      const link = screen.getByRole("link", { name: "Connect your AI" });
      expect(link.getAttribute("href")).toBe("/settings/mcp");
      // Only the note carries extra text; the header button stays small.
      expect(screen.queryByText(/No AI set up yet/) === null).toBe(
        variant === "compact"
      );
    }
  );
});
