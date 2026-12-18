import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
  profileSelect: vi.fn(),
  profileUpdate: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: mocks.getUser,
      onAuthStateChange: mocks.onAuthStateChange,
      updateUser: mocks.updateUser,
      signOut: mocks.signOut,
    },
    rpc: mocks.rpc,
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(() => ({ maybeSingle: mocks.profileSelect })) })),
      update: vi.fn((values) => {
        mocks.profileUpdate(values);
        return { eq: vi.fn().mockResolvedValue({ error: null }) };
      }),
    })),
  },
}));

import AdminRegistrationPage from "./AdminRegistrationPage";

const invitedAdmin = {
  id: "invited-admin-id",
  email: "approved.admin@example.org",
  email_confirmed_at: "2026-12-18T10:00:00.000Z",
};

function renderRegistrationPage() {
  return render(
    <MemoryRouter initialEntries={["/admin/register"]}>
      <Routes>
        <Route path="/admin/register" element={<AdminRegistrationPage />} />
        <Route path="/admin/login" element={<p>Admin Login Page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("invitation-only Admin Register page", () => {
  beforeEach(() => {
    mocks.getUser.mockResolvedValue({ data: { user: invitedAdmin }, error: null });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.profileSelect.mockResolvedValue({ data: { phone_number: null }, error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows the requested fields for a signed-in, confirmed administrator", async () => {
    renderRegistrationPage();

    expect(await screen.findByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email Address")).toHaveValue(invitedAdmin.email);
    expect(screen.getByLabelText("Mobile Number")).toBeInTheDocument();
    expect(screen.getByLabelText("Create Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Register" })).toBeInTheDocument();
  });

  it("saves valid setup details and redirects to Admin Login", async () => {
    renderRegistrationPage();

    fireEvent.change(await screen.findByLabelText("Full Name"), { target: { value: "Jordan Lee" } });
    fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: "+1 (555) 123-4567" } });
    fireEvent.change(screen.getByLabelText("Create Password"), { target: { value: "StrongPassword123" } });
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "StrongPassword123" } });
    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Registration is complete.");
    await waitFor(() => expect(screen.getByText("Admin Login Page")).toBeInTheDocument(), { timeout: 2500 });
    expect(mocks.profileUpdate).toHaveBeenCalledWith({ display_name: "Jordan Lee", phone_number: "+15551234567" });
    expect(mocks.updateUser).toHaveBeenCalledWith({
      password: "StrongPassword123",
      data: { display_name: "Jordan Lee", phone_number: "+15551234567" },
    });
  });

  it("does not reveal registration fields for an uninvited student", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "student-id", email: "student@example.org" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    renderRegistrationPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("A valid invitation for an authorized administrator is required");
    expect(screen.queryByLabelText("Create Password")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Register" })).not.toBeInTheDocument();
  });
});