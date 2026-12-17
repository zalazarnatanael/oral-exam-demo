"use client";

import { useState } from "react";
import { averageScore } from "../evidence";
import type { CriterionResult, Evaluation, Turn } from "../types";
import type { EvaluationState } from "./exam-app";
import { SupervisionReview } from "./supervision-review";
import type { Texts } from "./texts";
import { TranscriptView } from "./transcript-view";
import type { Supervision } from "./use-supervision";

type Props = {
  t: Texts;
  turns: Turn[];
  result: EvaluationState;
  /** null when the exam had no supervision. */
  supervision: Supervision | null;
  cameraUnavailable: boolean;
  onRetry: () => void;
  onRestart: () => void;
};

export function ExamReview({ t, turns, result, supervision, cameraUnavailable, onRetry, onRestart }: Props) {
  return (
    <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
      <div>
        {supervision && <SupervisionReview t={t} supervision={supervision} cameraUnavailable={cameraUnavailable} />}
        {result.status === "loading" && <p role="status" className="text-muted">{t.evaluating}</p>}
        {result.status === "empty" && <p role="status">{t.noAnswers}</p>}
        {result.status === "failed" && (
          <div role="alert">
            <p>{t.evaluationFailed}</p>
            <button type="button" onClick={onRetry} className="button-primary mt-4">{t.retry}</button>
          </div>
        )}
        {result.status === "ready" && <Grades t={t} evaluation={result.evaluation} />}
        <button type="button" onClick={onRestart} className="button-secondary mt-8">{t.restart}</button>
      </div>
      <section>
        <h2 className="mb-4 text-lg font-semibold">{t.transcript}</h2>
        <TranscriptView t={t} turns={turns} />
      </section>
    </div>
  );
}

function Grades({ t, evaluation }: { t: Texts; evaluation: Evaluation }) {
  const [scores, setScores] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(evaluation.results.map((item) => [item.criterion.id, item.suggestedScore])),
  );
  const [approved, setApproved] = useState(false);
  const values = evaluation.results.map((item) => scores[item.criterion.id]);
  const complete = values.every((value) => value !== null);

  return (
    <div>
      <div className="flex items-end justify-between gap-6">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{t.reviewTitle}</h2>
          <p className="mt-1 text-sm text-muted">{t.draftNote}</p>
        </div>
        <p className="text-right">
          <span className="block text-sm text-muted">{t.finalGrade}</span>
          <span className="text-4xl font-semibold tabular-nums">{averageScore(values) ?? "–"}</span>
          <span className="text-muted"> / 10</span>
        </p>
      </div>
      <p className="mt-5 leading-relaxed">{evaluation.summary}</p>

      <div className="mt-6 divide-y divide-line border-y border-line">
        {evaluation.results.map((item) => (
          <Grade
            key={item.criterion.id}
            t={t}
            item={item}
            score={scores[item.criterion.id]}
            locked={approved}
            onScore={(score) => setScores({ ...scores, [item.criterion.id]: score })}
          />
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        {approved ? (
          <>
            <p role="status" className="font-semibold text-success">✓ {t.approved}</p>
            <button type="button" onClick={() => setApproved(false)} className="button-secondary">{t.edit}</button>
          </>
        ) : (
          <>
            <button type="button" disabled={!complete} onClick={() => setApproved(true)} className="button-primary">
              {t.approve}
            </button>
            {!complete && <p className="text-sm text-muted">{t.missingScores}</p>}
          </>
        )}
      </div>
    </div>
  );
}

type GradeProps = {
  t: Texts;
  item: CriterionResult;
  score: number | null;
  locked: boolean;
  onScore: (score: number | null) => void;
};

function Grade({ t, item, score, locked, onScore }: GradeProps) {
  return (
    <article className="py-5">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-semibold">{item.criterion.name}</h3>
        <select
          aria-label={`${t.finalGrade}: ${item.criterion.name}`}
          value={score ?? ""}
          disabled={locked}
          onChange={(event) => onScore(event.target.value === "" ? null : Number(event.target.value))}
          className="rounded-lg border border-line bg-surface px-3 py-1.5 text-lg font-semibold tabular-nums"
        >
          <option value="">–</option>
          {Array.from({ length: 11 }, (_, value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </div>
      {item.suggestedScore === null ? (
        <p className="mt-1 text-sm font-medium text-warning">{t.noEvidence}</p>
      ) : (
        <p className="mt-1 text-sm text-muted">{t.suggested}: {item.suggestedScore}</p>
      )}
      <p className="mt-2 leading-relaxed">{item.rationale}</p>
      <ul className="mt-3 space-y-2">
        {item.quotes.map((quote, index) => (
          <li key={index} className="text-sm">
            <q className={quote.verified ? "" : "text-muted line-through"}>{quote.text}</q>
            <span className={`block ${quote.verified ? "text-success" : "text-warning"}`}>
              {quote.verified ? `✓ ${t.verified}` : t.unverified}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
