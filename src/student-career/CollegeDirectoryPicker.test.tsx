import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));

import { CollegeDirectoryPicker } from "./CollegeDirectoryPicker";

function TestProfileField() {
  const [collegeName, setCollegeName] = useState("");
  const [collegeId, setCollegeId] = useState<string | null>(null);
  return (
    <CollegeDirectoryPicker
      id="college-name"
      value={collegeName}
      collegeId={collegeId}
      requesterId="student-profile-id"
      onChange={(name, id) => {
        setCollegeName(name);
        setCollegeId(id);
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

describe("student college directory picker", () => {
  const insert = vi.fn();

  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    insert.mockReset().mockResolvedValue({ error: null });
    mocks.from.mockReset().mockReturnValue({ insert });
    mocks.rpc.mockReset().mockImplementation((name: string, args?: Record<string, string | number | null>) => {
      if (name === "list_college_directory_states") {
        return Promise.resolve({ data: [{ state_name: "Karnataka" }], error: null });
      }
      if (name === "list_college_directory_districts") {
        expect(args?.p_state).toBe("Karnataka");
        return Promise.resolve({ data: [{ district_name: "Mysuru" }], error: null });
      }
      if (name === "search_college_directory") {
        return Promise.resolve({
          data: [{
            id: "college-1",
            name: "Mysore Institute of Technology",
            state: "Karnataka",
            district: "Mysuru",
            institution_type: "Engineering",
            aishe_code: "C-12345",
            source_name: "AISHE",
            source_url: null,
            is_verified: true,
          }],
          error: null,
        });
      }
      throw new Error(`Unexpected RPC: ${name}`);
    });
  });

  it("loads linked state, district, and college choices in order", async () => {
    renderCollegeField();

    fireEvent.click(screen.getByRole("combobox", { name: "Select state" }));
    fireEvent.click(await screen.findByRole("option", { name: "Karnataka" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("list_college_directory_districts", { p_state: "Karnataka" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Select district" }));
    fireEvent.click(await screen.findByRole("option", { name: "Mysuru" }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("search_college_directory", expect.objectContaining({
      p_state: "Karnataka",
      p_district: "Mysuru",
      p_limit: 50,
    })));
    fireEvent.click(screen.getByRole("combobox", { name: "Choose college" }));
    fireEvent.change(await screen.findByLabelText("Search colleges in selected district"), {
      target: { value: "Mysore" },
    });
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("search_college_directory", expect.objectContaining({
      p_query: "Mysore",
      p_state: "Karnataka",
      p_district: "Mysuru",
      p_limit: 50,
    })));
    fireEvent.click(await screen.findByText("Mysore Institute of Technology"));

    expect(screen.getByRole("combobox", { name: "Choose college" })).toHaveTextContent("Mysore Institute of Technology");
    expect(await screen.findByText(/Selected from the verified AISHE college directory/)).toBeInTheDocument();
    expect(mocks.rpc).toHaveBeenCalledWith("list_college_directory_districts", { p_state: "Karnataka" });
  });

  it("keeps manual entry and missing-college review available", async () => {
    renderCollegeField();
    fireEvent.click(screen.getByRole("button", { name: "Enter college manually" }));
    fireEvent.change(screen.getByPlaceholderText("Enter your college or university"), {
      target: { value: "Example University" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Suggest this college for review" }));

    const dialog = within(screen.getByRole("dialog"));
    fireEvent.change(dialog.getByLabelText("State or union territory"), { target: { value: "Karnataka" } });
    fireEvent.change(dialog.getByLabelText("District"), { target: { value: "Bengaluru Urban" } });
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