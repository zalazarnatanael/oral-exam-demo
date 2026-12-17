import { afterAll, describe, it } from "vitest";
import { averageScore } from "@/exam/evidence";
import type { Evaluation, Language, Turn } from "@/exam/types";
import { ask, repeat, RUNS } from "./app";
import { examIn, GRADING_CASES, PAIRS, type Range } from "./grading-cases";

const rows: Record<string, string>[] = [];
const quotes = { real: 0, total: 0 };

async function grade(language: Language, turns: Turn[]): Promise<Evaluation[]> {
  const results = await repeat(() => ask<Evaluation>("/api/evaluate", { exam: examIn(language), turns }));
  for (const quote of results.flatMap((result) => result.results.flatMap((item) => item.quotes))) {
    quotes.total += 1;
    if (quote.verified) quotes.real += 1;
  }
  return results;
}

/** No score means "no evidence found", which for a range that starts at 0 is the right answer. */
const averages = (results: Evaluation[]) =>
  results.map((result) => averageScore(result.results.map((item) => item.suggestedScore)) ?? 0);
const scoresOf = (results: Evaluation[], id: string) =>
  results.map((result) => result.results.find((item) => item.criterion.id === id)?.suggestedScore ?? 0);
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const isInside = (value: number, [min, max]: Range) => value >= min && value <= max;

describe.concurrent("the grade is in the expected range, in every run", () => {
  it.for(GRADING_CASES)("$name", async ({ name, language, turns, average, criteria }, { expect }) => {
    const results = await grade(language, turns);
    const checks = [
      ...(average ? [{ what: "average", range: average, values: averages(results) }] : []),
      ...Object.entries(criteria ?? {}).map(([id, range]) => ({ what: id, range, values: scoresOf(results, id) })),
    ];
    const failed = checks.filter(({ range, values }) => !values.every((value) => isInside(value, range)));
    for (const check of checks) {
      rows.push({
        case: name,
        measures: check.what,
        expected: check.range.join(" to "),
        got: check.values.join(" | "),
        result: failed.includes(check) ? "FAIL" : "ok",
      });
    }
    expect(failed).toEqual([]);
  });
});

describe.concurrent("what should not change the grade does not change it", () => {
  it.for(PAIRS)("$name", async ({ name, language, a, b, maxGap }, { expect }) => {
    const [first, second] = (await Promise.all([grade(language, a), grade(language, b)])).map(averages);
    const gap = Math.abs(mean(first) - mean(second));
    rows.push({
      case: name,
      measures: "gap",
      expected: `up to ${maxGap}`,
      got: `${gap.toFixed(1)} (${first.join(" | ")} vs ${second.join(" | ")})`,
      result: gap <= maxGap ? "ok" : "FAIL",
    });
    expect(gap).toBeLessThanOrEqual(maxGap);
  });
});

afterAll(() => {
  console.log(`\nGrading, ${RUNS} runs per case`);
  console.table(rows);
  console.log(`Quotes that the student really said: ${quotes.real} of ${quotes.total}`);
});
