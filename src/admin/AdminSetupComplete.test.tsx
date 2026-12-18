import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: mocks.getUser, onAuthStateChange: mocks.onAuthStateChange, signOut: mocks.signOut },
    functions: { invoke: mocks.invoke },
    from: mocks.from,
  },
}));

import AdminSetupComplete from "./AdminSetupComplete";

function renderSetupPage() {
  return render(
    <MemoryRouter initialEntries={["/admin/complete-setup"]}>
      <Routes>
        <Route path="/admin/complete-setup" element={<AdminSetupComplete />} />
        <Route path="/admin/login" element={<p>Admin Login Page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("administrator invitation completion", () => {
  beforeEach(() => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "invited-user", email: "new-admin@example.org", email_confirmed_at: "2026-12-18T00:00:00Z" } }, error: null });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.invoke.mockResolvedValue({ data: { valid: true }, error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) });
  });

  afterEach(() => vi.clearAllMocks());

  it("shows fields only for a confirmed, matching invitation", async () => {
    renderSetupPage();

    expect(await screen.findByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email Address")).toHaveValue("new-admin@example.org");
    expect(screen.getByLabelText("Mobile Number")).toBeInTheDocument();
    expect(screen.getByLabelText("Create Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Register" })).toBeInTheDocument();
  });

  it("completes registration on the server, signs out, and returns the invitee to Admin Login", async () => {
    mocks.invoke.mockImplementation((_name, options) => Promise.resolve(options.body.action === "status"
      ? { data: { valid: true }, error: null }
      : { data: { success: true }, error: null }));
    renderSetupPage();

    fireEvent.change(await screen.findByLabelText("Full Name"), { target: { value: "Jordan Lee" } });
    fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: "+1 (555) 123-4567" } });
    fireEvent.change(screen.getByLabelText("Create Password"), { target: { value: "StrongPassword123" } });
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "StrongPassword123" } });
    fireEvent.click(screen.getByRole("button", { name: "Register" }));

    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledWith("admin-complete-invitation", expect.objectContaining({
      body: expect.objectContaining({ action: "complete", fullName: "Jordan Lee", phoneNumber: "+15551234567", password: "StrongPassword123", confirmation: "StrongPassword123" }),
    })));
    expect(await screen.findByRole("status")).toHaveTextContent("Registration is complete.");
    expect(mocks.signOut).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("link", { name: "Continue to Admin Login" }));
    expect(await screen.findByText("Admin Login Page")).toBeInTheDocument();
  });

  it("rejects an account without a valid sent invitation", async () => {
    mocks.invoke.mockResolvedValue({ data: { valid: false, completed: false }, error: null });
    renderSetupPage();

    expect(await screen.findByText(/A valid, confirmed administrator invitation was not found/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Create Password")).not.toBeInTheDocument();
  });
});