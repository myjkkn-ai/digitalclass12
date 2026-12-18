import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), from: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: mocks.invoke },
    from: mocks.from,
  },
}));

import { CareerPracticePanel } from "./CareerPracticePanel";

function createHistoryQuery() {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
  };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.order.mockReturnValue(chain);
  chain.limit.mockResolvedValue({ data: [], error: null });
  return chain;
}

function renderPracticePanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <CareerPracticePanel userId="student-test-id" />
    </QueryClientProvider>,
  );
}

describe("CareerPracticePanel", () => {
  beforeEach(() => {
    mocks.invoke.mockReset();
    mocks.from.mockImplementation(() => createHistoryQuery());
    mocks.invoke.mockImplementation((_name, { body }) => Promise.resolve(body.action === "finish"
      ? { data: { saved: true, feedback: {
        summary: "Your answer was relevant and clear.",
        dimensions: [
          { label: "Relevance", score: 80, note: "You answered the prompt." },
          { label: "Structure", score: 70, note: "Add a clearer sequence." },
          { label: "Specificity", score: 90, note: "You gave a concrete example." },
          { label: "Communication", score: 80, note: "Your explanation was easy to follow." },
        ],
        strengths: ["Concrete example"],
        nextSteps: ["Explain your result"],
        scorePercent: 80,
      } }, error: null }
      : { data: { answer: body.transcript ? "What was the result?" : "Tell me about a project you enjoyed." }, error: null }));
  });

  it("starts an interview, accepts an answer, and saves the evaluated result", async () => {
    renderPracticePanel();

    fireEvent.click(screen.getByRole("button", { name: "Start practice" }));
    expect(await screen.findByText("Tell me about a project you enjoyed.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Your response"), { target: { value: "I built a budget tracker." } });
    fireEvent.click(screen.getByRole("button", { name: "Send response" }));
    expect(await screen.findByText("What was the result?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Finish and get feedback" }));
    expect(await screen.findByText("Coaching estimate")).toBeInTheDocument();
    expect(screen.getByText("Coaching estimate").parentElement).toHaveTextContent("80");
    expect(await screen.findByText("Your answer was relevant and clear.")).toBeInTheDocument();
    await waitFor(() => expect(mocks.invoke).toHaveBeenCalledTimes(3));
    expect(mocks.invoke).toHaveBeenNthCalledWith(3, "career-practice", expect.objectContaining({
      body: expect.objectContaining({ action: "finish", transcript: expect.stringContaining("Student: I built a budget tracker.") }),
    }));
  });

  it("starts Tamil group-discussion practice with the selected topic", async () => {
    renderPracticePanel();
    fireEvent.click(screen.getByRole("button", { name: "Group discussion" }));
    fireEvent.change(screen.getByLabelText("Practice language"), { target: { value: "ta" } });
    fireEvent.click(screen.getByRole("button", { name: "Start practice" }));

    expect(await screen.findByText("Tell me about a project you enjoyed.")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("career-practice", expect.objectContaining({
      body: expect.objectContaining({ practiceType: "group_discussion", track: "ai_education", language: "ta" }),
    }));
  });
});