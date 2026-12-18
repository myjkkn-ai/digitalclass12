import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

async function verifySetupCode(code = "owner-held-code") {
  const input = await screen.findByLabelText("One-time setup code");
  await act(async () => {
    fireEvent.change(input, { target: { value: code } });
    fireEvent.click(screen.getByRole("button", { name: "Check One-Time Code" }));
  });
}

describe("one-time first-admin registration page", () => {
  beforeEach(() => {
    mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.invoke.mockImplementation((name, options) => Promise.resolve(name === "admin-complete-invitation"
      ? { data: { valid: false, completed: false }, error: null }
      : options.body.action === "status"
        ? { data: { available: true }, error: null }
        : { data: { success: true }, error: null }));
    mocks.signInWithPassword.mockResolvedValue({ data: { user: { id: "first-admin-id" } }, error: null });
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("requires the owner-held code before requesting setup status or showing registration fields", async () => {
    renderRegistrationPage();

    expect(await screen.findByLabelText("One-time setup code")).toBeInTheDocument();
    expect(mocks.invoke).not.toHaveBeenCalledWith("admin-first-setup", expect.anything());
    await verifySetupCode();

    expect(await screen.findByLabelText("Full Name")).toBeInTheDocument();
    expect(screen.getByLabelText("Email Address")).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile Number")).toBeInTheDocument();
    expect(screen.getByLabelText("Create Password")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm Password")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("admin-first-setup", { body: { action: "status", setupCode: "owner-held-code" } });
  });

  it("creates the first admin and redirects to the Admin Dashboard", async () => {
    renderRegistrationPage();
    await verifySetupCode();

    fireEvent.change(await screen.findByLabelText("Full Name"), { target: { value: "Jordan Lee" } });
    fireEvent.change(screen.getByLabelText("Email Address"), { target: { value: "OWNER@EXAMPLE.ORG" } });
    fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: "+1 (555) 123-4567" } });
    fireEvent.change(screen.getByLabelText("Create Password"), { target: { value: "StrongPassword123" } });
    fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: "StrongPassword123" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Create First Admin" })); });

    await waitFor(() => expect(screen.getByText("Admin Dashboard Page")).toBeInTheDocument());
    expect(mocks.invoke).toHaveBeenCalledWith("admin-first-setup", expect.objectContaining({
      body: expect.objectContaining({ action: "register", email: "owner@example.org", fullName: "Jordan Lee", phoneNumber: "+15551234567", setupCode: "owner-held-code" }),
    }));
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "owner@example.org", password: "StrongPassword123" });
  });

  it("shows a generic unavailable message without revealing administrator or bootstrap state", async () => {
    mocks.invoke.mockImplementation((name, options) => Promise.resolve(name === "admin-complete-invitation"
      ? { data: { valid: false, completed: false }, error: null }
      : { data: { available: false, hasAdministrator: true, bootstrapClaimed: true }, error: null }));
    renderRegistrationPage();
    await verifySetupCode();

    expect(await screen.findByText(/First-admin setup is not available/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Create Password")).not.toBeInTheDocument();
    expect(screen.queryByText(/administrator already exists|bootstrap.*claimed/i)).not.toBeInTheDocument();
  });

  it("does not reveal setup state when the submitted code is rejected", async () => {
    mocks.invoke.mockImplementation((name) => Promise.resolve(name === "admin-complete-invitation"
      ? { data: { valid: false, completed: false }, error: null }
      : { data: null, error: { message: "403" } }));
    renderRegistrationPage();
    await verifySetupCode("incorrect-code");

    expect(await screen.findByText(/The setup code could not be verified/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Create Password")).not.toBeInTheDocument();
  });

  it("routes a confirmed invited administrator to invitation completion without checking bootstrap state", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "invited-admin-id" } } }, error: null });
    mocks.invoke.mockImplementation((name) => Promise.resolve(name === "admin-complete-invitation"
      ? { data: { valid: true, completed: false }, error: null }
      : { data: { success: true }, error: null }));
    renderRegistrationPage();

    expect(await screen.findByText("Invitation Setup Page")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("admin-complete-invitation", { body: { action: "status" } });
    expect(mocks.invoke).not.toHaveBeenCalledWith("admin-first-setup", expect.anything());
  });
});