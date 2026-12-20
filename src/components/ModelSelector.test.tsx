import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { ModelSelector } from "@/components/ModelSelector";
import { useModelStore } from "@/store/modelStore";

function seed(hidden: string[] = []) {
  useModelStore.setState({
    modelsByProvider: { custom: ["gpt-4o", "gpt-4o-mini", "o3"] },
    hiddenModelsByProvider: { custom: hidden },
    activeModelPair: ["custom", "gpt-4o"],
  } as never);
}

describe("ModelSelector", () => {
  beforeEach(() => seed());

  it("sets the primary model", () => {
    render(<ModelSelector variant="compact" />);

    fireEvent.click(screen.getByRole("button", { name: /custom - gpt-4o/ }));
    // Control for the test below: the primary scope does show these options.
    expect(screen.getByText(/Advanced options/)).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("option", { name: "gpt-4o-mini" }));

    const state = useModelStore.getState();
    expect(state.activeModelPair).toEqual(["custom", "gpt-4o-mini"]);
  });

  it("lists every fetched model except the hidden ones", () => {
    seed(["o3"]);
    render(<ModelSelector variant="compact" />);
    fireEvent.click(screen.getByRole("button", { name: /custom - gpt-4o/ }));
    expect(screen.getByRole("option", { name: "gpt-4o-mini" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "o3" })).toBeNull();
  });

  it("search matches every word in any order, across provider and model", () => {
    render(<ModelSelector variant="compact" />);
    fireEvent.click(screen.getByRole("button", { name: /custom - gpt-4o/ }));
    const search = screen.getByRole("combobox", { name: "Search models" });

    fireEvent.change(search, { target: { value: "mini custom" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "gpt-4o-mini",
    ]);

    // Picking keeps the search text, so the box and the filtered list agree.
    fireEvent.mouseDown(screen.getByRole("option"));
    expect(useModelStore.getState().activeModelPair?.[1]).toBe("gpt-4o-mini");
    expect((search as HTMLInputElement).value).toBe("mini custom");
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
      } as never);
      render(<ModelSelector variant={variant} />);
      const link = screen.getByRole("link", { name: "Connect your assistant" });
      expect(link.getAttribute("href")).toBe("/settings#assistant");
    }
  );
});
