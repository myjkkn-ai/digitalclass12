import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: mocks.getUser, onAuthStateChange: mocks.onAuthStateChange },
    rpc: mocks.rpc,
    from: mocks.from,
  },
}));

import { RecruiterProtectedRoute } from "./RecruiterProtectedRoute";

describe("RecruiterProtectedRoute", () => {
  beforeEach(() => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "recruiter-id" } }, error: null });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.rpc.mockImplementation((name: string) => Promise.resolve({
      data: name === "is_current_user_active" ? false : true,
      error: null,
    }));
    mocks.from.mockReturnValue({
      select: () => ({
        eq: () => ({ maybeSingle: () => Promise.resolve({ data: { status: "approved" }, error: null }) }),
      }),
    });
  });

  it("sends a banned recruiter away from the dashboard even when approved", async () => {
    render(
      <MemoryRouter initialEntries={["/recruiter/dashboard"]}>
        <Routes>
          <Route element={<RecruiterProtectedRoute />}>
            <Route path="/recruiter/dashboard" element={<p>Recruiter dashboard</p>} />
          </Route>
          <Route path="/recruiter/access" element={<p>Recruiter access page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Recruiter access page")).toBeInTheDocument();
    expect(screen.queryByText("Recruiter dashboard")).not.toBeInTheDocument();
    expect(mocks.rpc).toHaveBeenCalledWith("is_current_user_active");
  });
});