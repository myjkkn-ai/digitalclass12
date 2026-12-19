import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

import { CareerInterestAssessmentPanel } from "./CareerInterestAssessmentPanel";

describe("CareerInterestAssessmentPanel", () => {
  beforeEach(() => {
    mocks.invoke.mockReset().mockResolvedValue({ data: { answer: "Consider software development, then try a small project." }, error: null });
  });

  it("requires all answers and requests AI recommendations from the student's selected answers", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={queryClient}><CareerInterestAssessmentPanel /></QueryClientProvider>);

    const submit = screen.getByRole("button", { name: "Get AI career recommendations" });
    expect(submit).toBeDisabled();
    expect(mocks.invoke).not.toHaveBeenCalled();

    const selectedOptions = [
      "Build an app or software tool",
      "Write or debug code",
      "Try a small technical solution",
      "Implement the working solution",
      "A tool that works reliably",
      "Programming and cloud tools",
      "Create a simple web or mobile app",
    ];
    for (const option of selectedOptions) fireEvent.click(screen.getByRole("radio", { name: option }));
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    expect(await screen.findByText("Consider software development, then try a small project.")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("career-assistant", expect.objectContaining({
      body: { messages: [expect.objectContaining({ content: expect.stringContaining("Build an app or software tool") })] },
    }));
  });
});