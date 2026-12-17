import { describe, expect, it } from "vitest";
import { addObservation, buildMoments, cameraCheckSchema, formatTime, frameTimes, toExamTime, type Finding, type Observation } from "./supervision";

const phone = (id: string, at: number): Observation => ({ id, kind: "phone", from: at, to: at, image: id });

describe("addObservation", () => {
  it("joins the same signal from nearby checks and keeps the first picture", () => {
    const list = addObservation([phone("a", 10_000)], phone("b", 19_000));
    expect(list).toEqual([{ id: "a", kind: "phone", from: 10_000, to: 19_000, image: "a" }]);
  });
  it("keeps the same signal apart when time has passed", () => {
    expect(addObservation([phone("a", 10_000)], phone("b", 60_000))).toHaveLength(2);
  });
  it("keeps different signals apart", () => {
    expect(addObservation([phone("a", 10_000)], { ...phone("b", 10_000), kind: "notes" })).toHaveLength(2);
  });
  it("counts every time the student leaves the page", () => {
    const left: Observation = { id: "a", kind: "left_page", from: 1_000, to: 2_000 };
    expect(addObservation([left], { ...left, id: "b", from: 4_000, to: 5_000 })).toHaveLength(2);
  });
  it("orders by time even if a check comes back late", () => {
    const list = addObservation([phone("late", 60_000)], phone("early", 5_000));
    expect(list.map((item) => item.id)).toEqual(["early", "late"]);
  });
});

it("does not accept a signal outside the list", () => {
  expect(cameraCheckSchema.safeParse({ signals: [{ kind: "nervous", frame: 1 }] }).success).toBe(false);
});

it("shows time as minutes and seconds", () => {
  expect(formatTime(65_900)).toBe("1:05");
});

describe("toExamTime", () => {
  const clock = { startedAt: 1_000, pauses: [{ from: 5_000, to: 8_000 }] };
  it("skips the pauses, as the recording does", () => {
    expect(toExamTime(clock, 4_000)).toBe(3_000);
    expect(toExamTime(clock, 10_000)).toBe(6_000);
  });
  it("stands still during a pause", () => {
    expect(toExamTime(clock, 6_500)).toBe(4_000);
    expect(toExamTime({ startedAt: 1_000, pauses: [{ from: 5_000, to: null }] }, 9_000)).toBe(4_000);
  });
});

describe("buildMoments", () => {
  const finding = (strength: Finding["strength"]): Finding => ({ strength, whatIsVisible: "", otherExplanation: "" });
  const answers = [
    { id: "a1", text: "One", from: 2_000, to: 8_000 },
    { id: "a2", text: "Two", from: 20_000, to: 30_000 },
  ];
  it("adds only the answers where something was found", () => {
    const moments = buildMoments([], answers, { a1: finding("none"), a2: finding("possible") });
    expect(moments.map((item) => item.id)).toEqual(["a2"]);
  });
  it("keeps a live signal even if the second look found nothing, so the teacher can see both", () => {
    const moments = buildMoments([phone("p", 10_000)], answers, { p: finding("none") });
    expect(moments).toMatchObject([{ id: "p", finding: { strength: "none" } }]);
  });
});

it("spreads the pictures inside the moment", () => {
  expect(frameTimes(0, 8_000)).toEqual([500, 1_500, 2_500, 3_500, 4_500, 5_500, 6_500, 7_500]);
});
