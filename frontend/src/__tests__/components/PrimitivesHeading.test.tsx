import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { EmptyState, FilterChip } from "@/components/site/Primitives";
import { renderWithProviders } from "./test-utils";

describe("EmptyState heading level", () => {
  it("renders an h1 when asked to be the page heading", () => {
    renderWithProviders(<EmptyState title="No articles" body="Try again" as="h1" testId="empty-heading" />);
    const empty = screen.getByTestId("empty-heading");
    expect(empty.querySelector("h1")).toHaveTextContent("No articles");
    expect(empty.querySelector("h3")).not.toBeInTheDocument();
  });

  it("defaults to h3 for in-section empty states", () => {
    renderWithProviders(<EmptyState title="No events" body="Try again" testId="empty-default" />);
    const empty = screen.getByTestId("empty-default");
    expect(empty.querySelector("h3")).toHaveTextContent("No events");
  });

  it("supports h2 as well", () => {
    renderWithProviders(<EmptyState title="No members" body="Try again" as="h2" testId="empty-h2" />);
    expect(screen.getByTestId("empty-h2").querySelector("h2")).toHaveTextContent("No members");
  });
});

describe("FilterChip selection", () => {
  it("announces toggle selection and retains its active fill without a layout animation", () => {
    const onSelect = vi.fn();
    renderWithProviders(<FilterChip label="Research" active onSelect={onSelect} />);
    const chip = screen.getByRole("button", { name: "Research", pressed: true });
    expect(chip.style.background).toBe("var(--tnl-action-bg)");
    expect(chip).not.toHaveAttribute("aria-selected");
    fireEvent.click(chip);
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("uses tab selection and a single tab stop instead of toggle semantics for batch tabs", () => {
    renderWithProviders(<div role="tablist" aria-label="Batch">
      <FilterChip label="2026" role="tab" active onSelect={() => {}} />
      <FilterChip label="2027" role="tab" active={false} onSelect={() => {}} />
    </div>);
    expect(screen.getByRole("tab", { selected: true })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { selected: false })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tab", { selected: true })).not.toHaveAttribute("aria-pressed");
  });
});
