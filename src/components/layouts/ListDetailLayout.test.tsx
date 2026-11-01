import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ListDetailLayout } from "./ListDetailLayout";

afterEach(cleanup);
const ui = (hasSelection: boolean, onBack = vi.fn()) => render(<ListDetailLayout list={<div>L</div>} detail={<div>D</div>} hasSelection={hasSelection} onBack={onBack} />);

describe("ListDetailLayout", () => {
  it("renders both panes; on phones the list is shown when nothing is selected", () => {
    ui(false);
    expect(screen.getByLabelText("List").className).toMatch(/\bblock\b/);
    expect(screen.getByLabelText("Details").className).toMatch(/hidden md:block/);
    expect(screen.queryByRole("button", { name: /back/i })).toBeNull();
  });
  it("with a selection the detail replaces the list on phones and offers Back", () => {
    const back = vi.fn(); ui(true, back);
    expect(screen.getByLabelText("List").className).toMatch(/hidden md:block/);
    fireEvent.click(screen.getByRole("button", { name: /back/i })); expect(back).toHaveBeenCalled();
  });
});
