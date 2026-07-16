import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccessibleGraph, EdgeDrawer } from "@/components/graph-view";
import { EmptyState, ErrorState, Loading, VerificationLabel } from "@/components/ui";
import { can } from "@/lib/roles";

describe("shared interface states", () => {
  it("announces loading and errors to assistive technology", () => {
    const { rerender } = render(<Loading label="Resolving evidence" />);
    expect(screen.getByRole("status")).toHaveTextContent("Resolving evidence");
    rerender(<ErrorState message="Source unavailable" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Source unavailable");
  });

  it("renders a useful empty state", () => {
    render(<EmptyState title="No investigations match" description="Adjust your filters." />);
    expect(screen.getByText("No investigations match")).toBeVisible();
  });

  it("does not rely on color alone for verification", () => {
    render(<VerificationLabel state="unverified_inference" />);
    expect(screen.getByText("unverified inference")).toBeVisible();
  });
});

describe("role restrictions", () => {
  it("allows viewers to read but not mutate", () => {
    expect(can("viewer", "view")).toBe(true);
    expect(can("viewer", "write")).toBe(false);
    expect(can("reviewer", "review")).toBe(true);
    expect(can("investigator", "write")).toBe(true);
  });
});

describe("accessible graph and evidence", () => {
  const edge = { id: "e1", source: "a", target: "b", type: "SHARES_ADDRESS_WITH", confidence: .62, verification_status: "unverified_inference", creation_method: "rules-based", explanation: "Shared normalized address only", evidence: [] };
  const graph = { nodes: [{ id: "a", type: "company", label: "A", jurisdiction: "RO", confidence: 1, review_state: "verified", source_count: 1 }, { id: "b", type: "company", label: "B", jurisdiction: "RO", confidence: 1, review_state: "verified", source_count: 1 }], edges: [edge], truncated: false, limits: {} };

  it("offers a keyboard-operable relationship table", () => {
    const select = vi.fn();
    render(<AccessibleGraph data={graph} onSelect={select} />);
    fireEvent.click(screen.getByRole("button", { name: /A.*shares address with.*B/i }));
    expect(select).toHaveBeenCalledWith(edge);
  });

  it("warns when edge evidence is an inference", () => {
    render(<EdgeDrawer edge={edge} onClose={() => {}} />);
    expect(screen.getByRole("dialog", { name: "Graph edge evidence" })).toHaveTextContent("not an established fact");
  });
});
