import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

import { CareerReadinessPanel } from "./CareerReadinessPanel";

describe("CareerReadinessPanel", () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue({
      data: {
        snapshot: {
          score: 72,
          assessedCategories: 3,
          totalCategories: 7,
          dimensions: [
            { key: "skills", label: "Self-rated skills", score: 80, evidence: "Two saved ratings.", source: "self-reported" },
            { key: "projects", label: "Project evidence", score: 34, evidence: "One student-entered project.", source: "self-reported" },
            { key: "certifications", label: "Certification records", score: 100, evidence: "Three self-entered records.", source: "self-reported" },
          ],
          missingCategories: ["learning checks", "practice", "resume", "career goal"],
        },
        explanation: { summary: "Your saved evidence suggests a starting point.", nextSteps: ["Add a resume.", "Take a learning check.", "Practice an interview."], caveat: "This is not a hiring result." },
      },
      error: null,
    });
  });

  it("requests a readiness review only after the student presses the button", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><CareerReadinessPanel /></QueryClientProvider>);

    expect(mocks.invoke).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Explanation language"), { target: { value: "ta" } });
    fireEvent.click(screen.getByRole("button", { name: "Calculate readiness" }));

    expect(await screen.findByText("72", { exact: true })).toBeInTheDocument();
    expect(await screen.findByText("Your saved evidence suggests a starting point.")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("student-career-readiness", { body: { language: "ta" } });
  });
});