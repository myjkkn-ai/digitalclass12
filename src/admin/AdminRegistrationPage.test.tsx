import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuthStateChange, signInWithPassword: mocks.signInWithPassword, signOut: mocks.signOut },
    functions: { invoke: mocks.invoke },
    rpc: mocks.rpc,
  },
}));

import AdminRegistrationPage from "./AdminRegistrationPage";

function renderRegistrationPage() {
  return render(
    <MemoryRouter initialEntries={["/admin/register"]}>
      <Routes>
        <Route path="/admin/register" element={<AdminRegistrationPage />} />
        <Route path="/admin/dashboard" element={<p>Admin Dashboard Page</p>} />
        <Route path="/admin/complete-setup" element={<p>Invitation Setup Page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("one-time first-admin registration page", () => {
  beforeEach(() => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.invoke.mockImplementation((name, options) => Promise.resolve(name === "admin-complete-invitation"
      ? { data: { valid: false, completed: false }, error: null }
      : options.body.action === "status"
        ? { data: { available: true, hasAdministrator: false, bootstrapClaimed: false, bootstrapReserved: false, setupCodeConfigured: true }, error: null }
        : { data: { success: true }, error: null }));
    mocks.signInWithPassword.mockResolvedValue({ data: { user: { id: "first-admin-id" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows the requested fields only while first-admin setup is available", async () => {
    renderRegistrationPage();

    expect(await screen.findByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email Address")).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile Number")).toBeInTheDocument();
    expect(screen.getByLabelText("Create Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toBeInTheDocument();
    expect(screen.getByLabelText("One-time setup code")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create First Admin" })).toBeInTheDocument();
  });

  it("creates the first admin and redirects to the Admin Dashboard", async () => {
    renderRegistrationPage();

    fireEvent.change(await screen.findByLabelText("Full Name"), { target: { value: "Jordan Lee" } });
    fireEvent.change(screen.getByLabelText("Email Address"), { target: { value: "OWNER@EXAMPLE.ORG" } });
    fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: "+1 (555) 123-4567" } });
    fireEvent.change(screen.getByLabelText("Create Password"), { target: { value: "StrongPassword123" } });
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "StrongPassword123" } });
    fireEvent.change(screen.getByLabelText("One-time setup code"), { target: { value: "owner-held-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Create First Admin" }));

    await waitFor(() => expect(screen.getByText("Admin Dashboard Page")).toBeInTheDocument());
    expect(mocks.invoke).toHaveBeenCalledWith("admin-first-setup", expect.objectContaining({
      body: expect.objectContaining({ action: "register", email: "owner@example.org", fullName: "Jordan Lee", phoneNumber: "+15551234567" }),
    }));
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "owner@example.org", password: "StrongPassword123" });
  });

  it("keeps first-admin registration closed when an administrator already exists", async () => {
    mocks.invoke.mockResolvedValue({ data: { available: false, hasAdministrator: true, bootstrapClaimed: true, bootstrapReserved: false, setupCodeConfigured: false }, error: null });
    renderRegistrationPage();

    expect(await screen.findByText(/First administrator setup has already been claimed/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Create Password")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create First Admin" })).not.toBeInTheDocument();
  });

  it("explains when the owner has not configured the setup code", async () => {
    mocks.invoke.mockResolvedValue({ data: { available: false, hasAdministrator: false, bootstrapClaimed: false, bootstrapReserved: false, setupCodeConfigured: false }, error: null });
    renderRegistrationPage();

    expect(await screen.findByText(/ADMIN_FIRST_SETUP_CODE in Project Settings/)).toBeInTheDocument();
  });

  it("routes a confirmed invited administrator to invitation completion instead of the claimed-bootstrap message", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "invited-admin-id" } } }, error: null });
    mocks.invoke.mockImplementation((name) => Promise.resolve(name === "admin-complete-invitation"
      ? { data: { valid: true, completed: false }, error: null }
      : { data: { available: false, hasAdministrator: true, bootstrapClaimed: true, bootstrapReserved: false, setupCodeConfigured: false }, error: null }));
    renderRegistrationPage();

    expect(await screen.findByText("Invitation Setup Page")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("admin-complete-invitation", { body: { action: "status" } });
    expect(mocks.invoke).not.toHaveBeenCalledWith("admin-first-setup", expect.anything());
  });
});