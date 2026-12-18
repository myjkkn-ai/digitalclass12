import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/ThemeModeToggle", () => ({ ThemeModeToggle: () => null }));

import EntryPage from "./EntryPage";

describe("EntryPage student registration navigation", () => {
  it("keeps Student Register pointed at the student registration page", () => {
    render(
      <MemoryRouter>
        <EntryPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Student Register" })).toHaveAttribute("href", "/student/register");
  });
});