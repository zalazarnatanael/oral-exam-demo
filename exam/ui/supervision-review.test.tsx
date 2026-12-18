// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Moment } from "../supervision";
import { SupervisionReview } from "./supervision-review";
import { TEXTS } from "./texts";
import type { Supervision } from "./use-supervision";

const t = TEXTS.es;
const phone: Moment = {
  id: "p",
  kind: "phone",
  from: 20_000,
  to: 20_000,
  finding: { strength: "strong", whatIsVisible: "Se ve un celular.", otherExplanation: "Una notificación." },
};
const BASE: Supervision = {
  report: { observations: [], checked: 5, failed: 0, pending: 0 },
  recording: { url: "blob:exam", duration: 60_000 },
  answers: [],
  moments: [phone],
  review: { status: "done", findings: {}, failed: 0 },
  reset: () => {},
  reviewAgain: vi.fn(),
};
const show = (change: Partial<Supervision> = {}, cameraUnavailable = false) =>
  render(<SupervisionReview t={t} supervision={{ ...BASE, ...change }} cameraUnavailable={cameraUnavailable} />);
const video = () => screen.getByLabelText<HTMLVideoElement>(t.recording);

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("timeline", () => {
  it("moves the video when the teacher drags the cursor", () => {
    show();
    const slider = screen.getByRole("slider", { name: t.position });
    fireEvent.change(slider, { target: { value: "30000" } });
    expect(video().currentTime).toBe(30);
    expect(slider.getAttribute("aria-valuetext")).toBe("0:30");
  });

  it("follows the video while it plays", () => {
    show();
    video().currentTime = 45;
    fireEvent.timeUpdate(video());
    expect(screen.getByRole<HTMLInputElement>("slider").value).toBe("45000");
  });

  it("plays from the moment when its mark is clicked", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: `${t.seeAt} 0:20: ${t.signals.phone}` }));
    expect(video().currentTime).toBe(20);
    expect(video().play).toHaveBeenCalled();
  });
});

describe("moments", () => {
  it("always shows the innocent explanation next to the signal", () => {
    show();
    expect(screen.getByText("Se ve un celular.")).toBeTruthy();
    expect(screen.getByText(/Una notificación/)).toBeTruthy();
  });

  it("lets the teacher change or undo a decision", async () => {
    show();
    const confirm = screen.getByRole("button", { name: t.confirm });
    const dismiss = screen.getByRole("button", { name: t.dismiss });
    const pressed = () => [confirm, dismiss].map((button) => button.getAttribute("aria-pressed"));
    await userEvent.click(confirm);
    expect(pressed()).toEqual(["true", "false"]);
    await userEvent.click(dismiss);
    expect(pressed()).toEqual(["false", "true"]);
    await userEvent.click(dismiss);
    expect(pressed()).toEqual(["false", "false"]);
  });

  it("keeps both decisions when two arrive before the screen updates", () => {
    const notes: Moment = { ...phone, id: "n", kind: "notes", from: 40_000, to: 40_000 };
    show({ moments: [phone, notes] });
    const [first, second] = screen.getAllByRole("listitem");
    act(() => {
      within(first).getByRole("button", { name: t.confirm }).click();
      within(second).getByRole("button", { name: t.dismiss }).click();
    });
    expect(within(first).getByRole("button", { name: t.confirm }).getAttribute("aria-pressed")).toBe("true");
    expect(within(second).getByRole("button", { name: t.dismiss }).getAttribute("aria-pressed")).toBe("true");
  });

  it("does not confuse «nothing found» with «nothing checked»", () => {
    show({ moments: [] });
    expect(screen.getByText(t.nothingObserved)).toBeTruthy();
    cleanup();
    show({ moments: [], recording: null, report: { ...BASE.report, checked: 0 } }, true);
    expect(screen.getByText(t.nothingChecked)).toBeTruthy();
    expect(screen.getByText(t.cameraUnavailable)).toBeTruthy();
  });

  it("shows what could not be analyzed, with a way to try again", async () => {
    show({ review: { status: "done", findings: {}, failed: 2 } });
    expect(screen.getByText(`${t.findingsFailed}: 2`)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: t.analyzeAgain }));
    expect(BASE.reviewAgain).toHaveBeenCalled();
  });
});
