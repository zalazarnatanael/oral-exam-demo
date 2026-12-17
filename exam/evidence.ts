import type { CheckedQuote, Criterion, DraftEvaluation, Evaluation, Turn } from "./types";

/** Below this, a "quote" such as "yes" would match almost any answer. */
const MIN_QUOTE_WORDS = 3;

function words(text: string): string[] {
  return (
    text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/**
 * A quote counts only if the student said those words, in that order, inside one answer.
 * Case, accents and punctuation are ignored because the transcriber decides them, not the student.
 */
export function isQuoteFromStudent(quote: string, turns: Turn[]): boolean {
  const needle = words(quote);
  if (needle.length < MIN_QUOTE_WORDS) return false;
  const phrase = ` ${needle.join(" ")} `;
  return turns.some(
    (turn) => turn.role === "student" && ` ${words(turn.text).join(" ")} `.includes(phrase),
  );
}

/**
 * Turns the model's draft into something a teacher can trust. The model can invent evidence,
 * so plain code checks every quote, and a score without real evidence is not shown as a score.
 */
export function checkEvidence(draft: DraftEvaluation, criteria: Criterion[], turns: Turn[]): Evaluation {
  const results = criteria.map((criterion) => {
    const graded = draft.criteria.find((item) => item.criterionId === criterion.id);
    const quotes: CheckedQuote[] = (graded?.quotes ?? []).map((text) => ({
      text,
      verified: isQuoteFromStudent(text, turns),
    }));
    return {
      criterion,
      suggestedScore: graded && quotes.some((quote) => quote.verified) ? graded.score : null,
      rationale: graded?.rationale ?? "",
      quotes,
    };
  });
  return { summary: draft.summary, results };
}

/** Average of the criteria that have a score. null when none has one. */
export function averageScore(scores: (number | null)[]): number | null {
  const valid = scores.filter((score): score is number => score !== null);
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((sum, score) => sum + score, 0) / valid.length) * 10) / 10;
}
