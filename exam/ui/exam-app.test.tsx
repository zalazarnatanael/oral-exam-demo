// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ExamApp } from "./exam-app";
import { ExamReview } from "./exam-review";
import { TEXTS } from "./texts";

const t = TEXTS.en;
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
afterEach(cleanup);

describe("preparing the exam", () => {
  const otherDocument = "Luffy wants to find the One Piece and become the king of the pirates. ".repeat(2);

  it("does not start with the questions of another document", async () => {
    const questions = ["What does Luffy want?", "Why?", "And you?"];
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ questions })));
    render(<ExamApp />);
    expect(button(t.start).disabled).toBe(false);

    fireEvent.change(screen.getByLabelText(t.document), { target: { value: otherDocument } });
    expect(button(t.start).disabled).toBe(true);

    await userEvent.click(button(t.createQuestions));
    expect(await screen.findByDisplayValue(questions[0])).toBeTruthy();
    expect(button(t.start).disabled).toBe(false);
  });

  it("explains why the questions could not be created", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "no_credit" }, { status: 502 })));
    render(<ExamApp />);
    await userEvent.click(button(t.recreateQuestions));
    expect((await screen.findByRole("alert")).textContent).toBe(t.errors.no_credit);
  });

  it("changes the whole screen to Spanish", async () => {
    render(<ExamApp />);
    await userEvent.click(button("Español"));
    expect(button(TEXTS.es.start).disabled).toBe(false);
  });
});

describe("grading", () => {
  it("the teacher must score what has no evidence before approving", async () => {
    const result = (id: string, suggestedScore: number | null) => ({
      criterion: { id, name: id, description: "" },
      suggestedScore,
      rationale: "",
      quotes: [],
    });
    const evaluation = { summary: "", results: [result("Depth", 8), result("Examples", null)] };
    render(
      <ExamReview
        t={t}
        turns={[]}
        result={{ status: "ready", evaluation }}
        supervision={null}
        cameraUnavailable={false}
        onRetry={() => {}}
        onRestart={() => {}}
      />,
    );
    expect(button(t.approve).disabled).toBe(true);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: `${t.finalGrade}: Examples` }), "6");
    await userEvent.click(button(t.approve));
    expect(screen.getByText(`✓ ${t.approved}`)).toBeTruthy();
    expect(screen.queryByText(t.supervisionTitle)).toBeNull();
  });
});
