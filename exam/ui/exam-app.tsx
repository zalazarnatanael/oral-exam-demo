"use client";

import { useCallback, useRef, useState } from "react";
import { SAMPLES, type Sample } from "../samples";
import type { SpokenAnswer } from "../supervision";
import type { Evaluation, Exam, Language, Turn } from "../types";
import { ExamCall } from "./exam-call";
import { ExamReview } from "./exam-review";
import { ExamSetup } from "./exam-setup";
import { TEXTS } from "./texts";
import { useCamera } from "./use-camera";
import { useExamCall, type CallError, type SpeechTimes } from "./use-exam-call";
import { useSupervision } from "./use-supervision";

export type AnalysisState = { status: "idle" } | { status: "loading" } | { status: "failed"; error: CallError };
type Step = "setup" | "call" | "review";
export type EvaluationState =
  | { status: "loading" }
  | { status: "empty" }
  | { status: "failed" }
  | { status: "ready"; evaluation: Evaluation };

function examFrom(sample: Sample, language: Language): Exam {
  return {
    language,
    document: sample.document[language],
    questions: sample.questions[language],
    criteria: sample.criteria[language],
  };
}

/** Questions belong to one document in one language. If either changes, they are stale. */
function questionsKey(exam: Pick<Exam, "language" | "document">): string {
  return `${exam.language}:${exam.document.trim()}`;
}

export function ExamApp() {
  const [step, setStep] = useState<Step>("setup");
  const [sampleId, setSampleId] = useState<Sample["id"] | null>(SAMPLES[0].id);
  const [exam, setExam] = useState<Exam>(() => examFrom(SAMPLES[0], "en"));
  const [questionsFor, setQuestionsFor] = useState(() => questionsKey(exam));
  const [analysis, setAnalysis] = useState<AnalysisState>({ status: "idle" });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [result, setResult] = useState<EvaluationState>({ status: "loading" });
  /** Not part of the exam on purpose: the evaluation must not know about it. */
  const [supervised, setSupervised] = useState(true);
  /** Answers with their time of the day. null until the exam ends. */
  const [spoken, setSpoken] = useState<SpokenAnswer[] | null>(null);
  const camera = useCamera();
  const { open: openCamera, close: closeCamera } = camera;
  const request = useRef(0);
  const t = TEXTS[exam.language];

  const evaluate = useCallback(async (current: Exam, transcript: Turn[]) => {
    const id = ++request.current;
    if (!transcript.some((turn) => turn.role === "student")) return setResult({ status: "empty" });
    setResult({ status: "loading" });
    const response = await fetch("/api/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exam: current, turns: transcript }),
    }).catch(() => null);
    const evaluation = response?.ok ? ((await response.json().catch(() => null)) as Evaluation | null) : null;
    if (id !== request.current) return;
    setResult(evaluation ? { status: "ready", evaluation } : { status: "failed" });
  }, []);

  const onFinish = useCallback(
    (transcript: Turn[], speech: SpeechTimes) => {
      closeCamera();
      setSpoken(
        transcript.flatMap(({ id, role, text }) => (role === "student" && speech[id] ? [{ id, text, ...speech[id] }] : [])),
      );
      setTurns(transcript);
      setStep("review");
      void evaluate(exam, transcript);
    },
    [closeCamera, evaluate, exam],
  );
  const call = useExamCall(onFinish, closeCamera);
  const supervision = useSupervision({
    language: exam.language,
    camera: camera.stream,
    microphone: call.microphoneStream,
    examiner: call.examinerStream,
    live: supervised && call.status === "live",
    spoken,
    watching: supervised && call.status === "live" && !call.paused,
    paused: supervised && call.status === "live" && call.paused,
  });

  function changeLanguage(language: Language) {
    const sample = SAMPLES.find((item) => item.id === sampleId);
    if (sample) chooseSample(sample, language);
    else setExam({ ...exam, language });
  }

  function chooseSample(sample: Sample, language: Language) {
    const next = examFrom(sample, language);
    setSampleId(sample.id);
    setExam(next);
    setQuestionsFor(questionsKey(next));
    setAnalysis({ status: "idle" });
  }

  /** The document and the language are locked while this runs, so the answer always matches them. */
  async function createQuestions() {
    const { language, document } = exam;
    setAnalysis({ status: "loading" });
    const response = await fetch("/api/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language, document }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { questions?: string[]; error?: CallError } | null;
    const questions = body?.questions;
    if (!response?.ok || !questions) {
      return setAnalysis({ status: "failed", error: body?.error ?? (response ? "openai_error" : "connection") });
    }
    setSampleId(null);
    setExam((current) => ({ ...current, questions }));
    setQuestionsFor(questionsKey({ language, document }));
    setAnalysis({ status: "idle" });
  }

  async function start() {
    setStep("call");
    setSpoken(null);
    supervision.reset();
    // First the camera, so that no permission question appears over the examiner's greeting.
    if (supervised && !(await openCamera())) return;
    void call.start(exam);
  }

  function backToSetup() {
    request.current += 1;
    call.cancel();
    closeCamera();
    setSpoken(null);
    supervision.reset();
    setStep("setup");
  }

  const stepIndex = { setup: 0, call: 1, review: 2 }[step];

  return (
    <div lang={exam.language} className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Viva</h1>
          <p className="text-sm text-muted">{t.tagline}</p>
        </div>
        <div role="group" aria-label={t.language} className="flex rounded-lg border border-line bg-surface p-1">
          {(["en", "es"] as const).map((language) => (
            <button
              key={language}
              type="button"
              disabled={step !== "setup" || analysis.status === "loading"}
              aria-pressed={exam.language === language}
              onClick={() => changeLanguage(language)}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted aria-pressed:bg-accent aria-pressed:text-white enabled:cursor-pointer disabled:opacity-60"
            >
              {language === "en" ? "English" : "Español"}
            </button>
          ))}
        </div>
      </header>

      <ol className="flex gap-6 py-5 text-sm">
        {t.steps.map((name, index) => (
          <li
            key={name}
            aria-current={index === stepIndex ? "step" : undefined}
            className="text-muted aria-[current=step]:font-semibold aria-[current=step]:text-accent"
          >
            {index + 1}. {name}
          </li>
        ))}
      </ol>

      <main className="flex-1 pb-10">
        {step === "setup" && (
          <ExamSetup
            t={t}
            exam={exam}
            sampleId={sampleId}
            questionsReady={questionsFor === questionsKey(exam)}
            analysis={analysis}
            onSample={(sample) => chooseSample(sample, exam.language)}
            onCreateQuestions={() => void createQuestions()}
            onChange={(change) => {
              setSampleId(null);
              setExam({ ...exam, ...change });
            }}
            supervised={supervised}
            onSupervised={setSupervised}
            onStart={() => void start()}
          />
        )}
        {step === "call" && (
          <ExamCall
            t={t}
            criteria={exam.criteria}
            call={call}
            supervised={supervised}
            camera={camera.stream}
            cameraUnavailable={camera.unavailable}
            onRetry={() => void start()}
            onCancel={backToSetup}
          />
        )}
        {step === "review" && (
          <ExamReview
            t={t}
            turns={turns}
            result={result}
            supervision={supervised ? supervision : null}
            cameraUnavailable={camera.unavailable}
            onRetry={() => void evaluate(exam, turns)}
            onRestart={backToSetup}
          />
        )}
      </main>
    </div>
  );
}
