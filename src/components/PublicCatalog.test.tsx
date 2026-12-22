import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PublicToolList } from "./PublicCatalog";

describe("PublicToolList", () => {
  it("renders only tool name and category for available tools", () => {
    render(
      <PublicToolList
        tools={[
          { _id: "tool_1", name: "Cordless Drill", category: "power-tools" },
          { _id: "tool_2", name: "Camp Stove", category: "camping" },
        ]}
      />
    );

    expect(screen.getByText("Cordless Drill")).toBeInTheDocument();
    expect(screen.getByText("Power Tools")).toBeInTheDocument();
    expect(screen.getByText("Camp Stove")).toBeInTheDocument();
    expect(screen.getByText("Camping")).toBeInTheDocument();
    expect(screen.queryByText(/owner/i)).not.toBeInTheDocument();
  });

  it("renders empty state when no tools are available", () => {
    render(<PublicToolList tools={[]} />);
    expect(
      screen.getByText("No tools are currently listed as available.")
    ).toBeInTheDocument();
  });
});
