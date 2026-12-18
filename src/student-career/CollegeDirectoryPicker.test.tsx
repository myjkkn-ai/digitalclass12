import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from },
}));

import { CollegeDirectoryPicker } from "./CollegeDirectoryPicker";

function TestProfileField() {
  const [collegeName, setCollegeName] = useState("");
  return (
    <CollegeDirectoryPicker
      id="college-name"
      value={collegeName}
      requesterId="student-profile-id"
      onChange={(name, collegeId) => {
        expect(collegeId).toBeNull();
        setCollegeName(name);
      }}
    />
  );
}

function renderCollegeField() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <TestProfileField />
    </QueryClientProvider>,
  );
}

describe("student college profile entry", () => {
  const insert = vi.fn();

  beforeEach(() => {
    insert.mockReset().mockResolvedValue({ error: null });
    mocks.from.mockReset().mockReturnValue({ insert });
  });

  it("keeps manual college entry while hiding directory lookup controls", () => {
    renderCollegeField();

    fireEvent.change(screen.getByPlaceholderText("Enter your college or university"), {
      target: { value: "Example University" },
    });

    expect(screen.getByDisplayValue("Example University")).toBeInTheDocument();
    expect(screen.getByText(/Directory search is administrator-only/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("lets students suggest a missing college with manually entered location details", async () => {
    renderCollegeField();
    fireEvent.change(screen.getByPlaceholderText("Enter your college or university"), {
      target: { value: "Example University" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Suggest this college for review" }));

    fireEvent.change(screen.getByLabelText("State or union territory"), {
      target: { value: "Karnataka" },
    });
    fireEvent.change(screen.getByLabelText("District"), { target: { value: "Bengaluru Urban" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    await waitFor(() => expect(insert).toHaveBeenCalledWith({
      submitted_by: "student-profile-id",
      proposed_name: "Example University",
      state: "Karnataka",
      district: "Bengaluru Urban",
      supporting_url: null,
    }));
  });
});