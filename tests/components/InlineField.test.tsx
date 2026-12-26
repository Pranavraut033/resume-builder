import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { InlineField } from "@/components/job-v2/resume/InlineField";

it("an untouched draft does not undo a value that changed while it was open", () => {
  const onChange = vi.fn();
  const { rerender } = render(<InlineField value="old" onChange={onChange} />);
  fireEvent.click(screen.getByText("old"));
  rerender(<InlineField value="assistant" onChange={onChange} />);
  fireEvent.blur(screen.getByDisplayValue("old"));
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByText("assistant")).toBeInTheDocument();

  fireEvent.click(screen.getByText("assistant"));
  const input = screen.getByDisplayValue("assistant");
  fireEvent.change(input, { target: { value: "mine" } });
  fireEvent.blur(input);
  expect(onChange).toHaveBeenCalledWith("mine");
});
