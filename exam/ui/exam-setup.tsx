"use client";

import { SAMPLES, type Sample } from "../samples";
import { examSchema, type Criterion, type Exam } from "../types";
import type { AnalysisState } from "./exam-app";
import type { Texts } from "./texts";

const FIELD = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-base sm:text-sm";

type Props = {
  t: Texts;
  exam: Exam;
  sampleId: Sample["id"] | null;
  questionsReady: boolean;
  analysis: AnalysisState;
  onSample: (sample: Sample) => void;
  onCreateQuestions: () => void;
  onChange: (change: Partial<Exam>) => void;
  supervised: boolean;
  onSupervised: (supervised: boolean) => void;
  onStart: () => void;
};

export function ExamSetup(props: Props) {
  const { t, exam, sampleId, questionsReady, analysis, onSample, onCreateQuestions, onChange, onStart } = props;
  const { supervised, onSupervised } = props;
  const tooShort = exam.document.trim().length < 80;
  const analyzing = analysis.status === "loading";
  const valid = questionsReady && !analyzing && examSchema.safeParse(exam).success;

  function changeCriterion(id: string, change: Partial<Criterion>) {
    onChange({ criteria: exam.criteria.map((item) => (item.id === id ? { ...item, ...change } : item)) });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onStart();
      }}
    >
      <h2 className="text-xl font-semibold tracking-tight">{t.setupTitle}</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {SAMPLES.map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={analyzing}
            aria-pressed={sampleId === sample.id}
            onClick={() => onSample(sample)}
            className="cursor-pointer rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium aria-pressed:border-accent aria-pressed:text-accent"
          >
            {sample.title[exam.language]}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[3fr_2fr]">
        <div>
          <label htmlFor="document" className="text-sm font-semibold">{t.document}</label>
          <p id="document-hint" className="text-sm text-muted">{tooShort ? t.documentShort : t.documentHint}</p>
          <textarea
            id="document"
            aria-describedby="document-hint"
            aria-invalid={tooShort}
            rows={24}
            readOnly={analyzing}
            maxLength={12_000}
            value={exam.document}
            onChange={(event) => onChange({ document: event.target.value })}
            className={`${FIELD} mt-2 leading-relaxed`}
          />
        </div>

        <div className="space-y-6">
          <section aria-labelledby="questions-title" aria-busy={analyzing}>
            <h3 id="questions-title" className="text-sm font-semibold">{t.questions}</h3>
            <p role="status" className="text-sm text-muted">
              {analyzing ? t.creatingQuestions : questionsReady ? t.questionsHint : t.questionsNeeded}
            </p>
            {questionsReady && (
              <ol className="mt-2 space-y-2">
                {exam.questions.map((question, index) => (
                  <li key={index}>
                    <textarea
                      aria-label={`${t.question} ${index + 1}`}
                      rows={3}
                      maxLength={400}
                      readOnly={analyzing}
                      value={question}
                      onChange={(event) =>
                        onChange({ questions: exam.questions.map((old, i) => (i === index ? event.target.value : old)) })
                      }
                      className={FIELD}
                    />
                  </li>
                ))}
              </ol>
            )}
            {analysis.status === "failed" && (
              <p role="alert" className="mt-2 text-sm text-warning">{t.errors[analysis.error]}</p>
            )}
            <button
              type="button"
              disabled={analyzing || tooShort}
              onClick={onCreateQuestions}
              className={`mt-2 w-full ${questionsReady ? "button-secondary" : "button-primary"}`}
            >
              {questionsReady ? t.recreateQuestions : t.createQuestions}
            </button>
          </section>
          <fieldset>
            <legend className="text-sm font-semibold">{t.criteria}</legend>
            <div className="mt-2 space-y-4">
              {exam.criteria.map((criterion) => (
                <div key={criterion.id} className="space-y-1.5 border-l-2 border-accent pl-3">
                  <input
                    aria-label={t.criterionName}
                    maxLength={80}
                    value={criterion.name}
                    onChange={(event) => changeCriterion(criterion.id, { name: event.target.value })}
                    className={`${FIELD} font-medium`}
                  />
                  <textarea
                    aria-label={t.criterionDescription}
                    rows={2}
                    maxLength={300}
                    value={criterion.description}
                    onChange={(event) => changeCriterion(criterion.id, { description: event.target.value })}
                    className={FIELD}
                  />
                </div>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="mb-4 flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={supervised}
                onChange={(event) => onSupervised(event.target.checked)}
                className="mt-0.5 size-4 accent-accent"
              />
              <span>
                <span className="font-semibold">{t.supervise}</span>
                <span className="block text-muted">{t.superviseHint}</span>
              </span>
            </label>
            <button type="submit" disabled={!valid} className="button-primary w-full">{t.start}</button>
            <p className="mt-2 text-sm text-muted">{supervised ? t.startHintCamera : t.startHint}</p>
          </div>
        </div>
      </div>
    </form>
  );
}
