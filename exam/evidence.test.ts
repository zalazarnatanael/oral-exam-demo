import { describe, expect, it } from "vitest";
import { averageScore, checkEvidence, isQuoteFromStudent } from "./evidence";
import type { Turn } from "./types";

const turns: Turn[] = [
  { id: "1", role: "examiner", text: "Why did you use signed URLs for the videos?" },
  { id: "2", role: "student", text: "Because the files are private, so each link expires. It's safer." },
  { id: "3", role: "student", text: "La migración salió bien, sin cortar el servicio." },
];

describe("isQuoteFromStudent", () => {
  it("accepts the student's exact words", () => {
    expect(isQuoteFromStudent("the files are private", turns)).toBe(true);
  });
  it("ignores case, accents, apostrophes and punctuation", () => {
    expect(isQuoteFromStudent("LA MIGRACION SALIO BIEN", turns)).toBe(true);
    expect(isQuoteFromStudent("each link expires, it’s safer", turns)).toBe(true);
  });
  it("rejects words the student never said", () => {
    expect(isQuoteFromStudent("I designed the whole system alone", turns)).toBe(false);
  });
  it("rejects words that came from the examiner", () => {
    expect(isQuoteFromStudent("signed URLs for the videos", turns)).toBe(false);
  });
  it("rejects a quote stitched from two answers", () => {
    expect(isQuoteFromStudent("It's safer La migración salió bien", turns)).toBe(false);
  });
  it("rejects partial words and quotes too short to prove anything", () => {
    expect(isQuoteFromStudent("files are priv", turns)).toBe(false);
    expect(isQuoteFromStudent("the files", turns)).toBe(false);
  });
});

describe("checkEvidence", () => {
  const criteria = [
    { id: "depth", name: "Depth", description: "" },
    { id: "clarity", name: "Clarity", description: "" },
    { id: "examples", name: "Examples", description: "" },
  ];
  const result = checkEvidence(
    {
      summary: "ok",
      criteria: [
        { criterionId: "depth", score: 8, rationale: "a", quotes: ["the files are private", "I know Kubernetes well"] },
        { criterionId: "clarity", score: 9, rationale: "b", quotes: ["I explained everything perfectly"] },
      ],
    },
    criteria,
    turns,
  );

  it("keeps a score backed by at least one real quote and marks the invented one", () => {
    expect(result.results[0].suggestedScore).toBe(8);
    expect(result.results[0].quotes.map((quote) => quote.verified)).toEqual([true, false]);
  });
  it("drops a score whose evidence was invented", () => {
    expect(result.results[1].suggestedScore).toBeNull();
  });
  it("still shows a criterion that the model forgot", () => {
    expect(result.results[2]).toMatchObject({ suggestedScore: null, quotes: [] });
  });
});

describe("averageScore", () => {
  it("skips criteria without a score", () => {
    expect(averageScore([8, null, 7])).toBe(7.5);
    expect(averageScore([null])).toBeNull();
  });
});
