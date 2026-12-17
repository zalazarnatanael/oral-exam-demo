"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addObservation,
  buildMoments,
  cameraCheckSchema,
  cameraSignalSchema,
  EMPTY_REPORT,
  findingSchema,
  FRAMES_PER_CHECK,
  frameTimes,
  toExamTime,
  type ExamClock,
  type Finding,
  type Observation,
  type SpokenAnswer,
} from "../supervision";
import type { Language } from "../types";
import { openRecording, picturesAt, takePicture } from "./recording";

const FRAME_EVERY_MS = 3_000;
const LIVE_WIDTH = 512;
const REVIEW_WIDTH = 640;
/** The second look also sees a little before and after the signal. */
const AROUND_SIGNAL_MS = 2_000;
/** Shorter answers, such as "yes", have nothing to read. */
const MIN_ANSWER_MS = 2_000;

type Frame = { image: string; at: number };
export type Recording = { url: string; duration: number };
export type Review = { status: "waiting" | "running" | "done"; findings: Record<string, Finding>; failed: number };
const NO_REVIEW: Review = { status: "waiting", findings: {}, failed: 0 };

type Options = {
  language: Language;
  camera: MediaStream | null;
  microphone: MediaStream | null;
  examiner: MediaStream | null;
  live: boolean;
  watching: boolean;
  paused: boolean;
  /** Answers with times of the day. They arrive when the exam ends. */
  spoken: SpokenAnswer[] | null;
};
export type Supervision = ReturnType<typeof useSupervision>;

async function post(path: string, body: object): Promise<unknown> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  return response?.ok ? response.json().catch(() => null) : null;
}

/** Records the exam and collects moments for the teacher. It never decides anything about the student. */
export function useSupervision(options: Options) {
  const { language, camera, microphone, examiner, live, watching, paused, spoken } = options;
  const [report, setReport] = useState(EMPTY_REPORT);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [answers, setAnswers] = useState<SpokenAnswer[]>([]);
  const [review, setReview] = useState(NO_REVIEW);
  const [attempt, setAttempt] = useState(0);
  const clock = useRef<ExamClock | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const recordingUrl = useRef<string | null>(null);
  /** Changes with every exam, so that a late result of an old one is ignored. */
  const examId = useRef(0);

  const reset = useCallback(() => {
    examId.current += 1;
    clock.current = null;
    // Closing the page frees it too. Not on unmount: a hot reload would delete it during a review.
    if (recordingUrl.current) URL.revokeObjectURL(recordingUrl.current);
    recordingUrl.current = null;
    setReport(EMPTY_REPORT);
    setRecording(null);
    setAnswers([]);
    setReview(NO_REVIEW);
  }, []);

  const now = useCallback(() => {
    clock.current ??= { startedAt: Date.now(), pauses: [] };
    return toExamTime(clock.current, Date.now());
  }, []);

  const add = useCallback((found: Omit<Observation, "id">) => {
    const observation = { ...found, id: crypto.randomUUID() };
    setReport((old) => ({ ...old, observations: addObservation(old.observations, observation) }));
  }, []);

  const check = useCallback(
    async (frames: Frame[]) => {
      const id = examId.current;
      setReport((old) => ({ ...old, pending: old.pending + 1 }));
      const result = cameraCheckSchema.safeParse(await post("/api/observe", { frames: frames.map((f) => f.image) }));
      if (id !== examId.current) return;
      for (const { kind, frame } of result.data?.signals ?? []) {
        const { image, at } = frames[frame - 1];
        add({ kind, from: at, to: at, image });
      }
      setReport((old) => ({
        ...old,
        pending: old.pending - 1,
        checked: old.checked + (result.success ? 1 : 0),
        failed: old.failed + (result.success ? 0 : 1),
      }));
    },
    [add],
  );

  // This effect goes first: the recording and the clock have to start together.
  useEffect(() => {
    if (!live || !camera || !microphone || !examiner) return;
    const id = examId.current;
    // A recorder takes one audio track, so both voices are mixed into one.
    const audio = new AudioContext();
    const mix = audio.createMediaStreamDestination();
    for (const voice of [microphone, examiner]) audio.createMediaStreamSource(voice).connect(mix);
    const media = new MediaRecorder(new MediaStream([...camera.getVideoTracks(), ...mix.stream.getAudioTracks()]), {
      videoBitsPerSecond: 800_000,
    });
    const parts: Blob[] = [];
    let duration = 0;
    media.ondataavailable = (event) => parts.push(event.data);
    media.onstop = () => {
      void audio.close();
      if (id !== examId.current) return;
      const url = URL.createObjectURL(new Blob(parts, { type: media.mimeType }));
      recordingUrl.current = url;
      setRecording({ url, duration });
    };
    media.start();
    now();
    recorder.current = media;
    return () => {
      duration = now();
      recorder.current = null;
      if (media.state !== "inactive") media.stop();
    };
  }, [camera, examiner, live, microphone, now]);

  useEffect(() => {
    if (!watching || !camera) return;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = camera;
    void video.play().catch(() => undefined);
    let frames: Frame[] = [];
    const timer = setInterval(() => {
      const image = takePicture(video, LIVE_WIDTH);
      if (!image) return;
      frames.push({ image, at: now() });
      if (frames.length < FRAMES_PER_CHECK) return;
      void check(frames);
      frames = [];
    }, FRAME_EVERY_MS);
    return () => {
      clearInterval(timer);
      video.srcObject = null;
    };
  }, [camera, check, now, watching]);

  // Another tab hides the page; another window only takes the focus. Both count as leaving.
  useEffect(() => {
    if (!watching) return;
    let leftAt: number | null = null;
    now();
    const leave = () => {
      leftAt ??= now();
    };
    const comeBack = () => {
      if (leftAt === null) return;
      add({ kind: "left_page", from: leftAt, to: now() });
      leftAt = null;
    };
    const onVisibility = () => {
      if (document.hidden) leave();
      else if (document.hasFocus()) comeBack();
    };
    window.addEventListener("blur", leave);
    window.addEventListener("focus", comeBack);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      comeBack();
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", comeBack);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [add, now, watching]);

  // Nothing is recorded during a pause, so the teacher should at least know that it happened.
  useEffect(() => {
    if (!paused) return;
    const at = now();
    const pause: ExamClock["pauses"][number] = { from: Date.now(), to: null };
    clock.current?.pauses.push(pause);
    if (recorder.current?.state === "recording") recorder.current.pause();
    return () => {
      pause.to = Date.now();
      if (recorder.current?.state === "paused") recorder.current.resume();
      add({ kind: "paused", from: at, to: at, pausedFor: pause.to - pause.from });
    };
  }, [add, now, paused]);

  // The second look starts when the recording, the answers and every live check are ready.
  const { observations, pending } = report;
  useEffect(() => {
    if (!recording || !spoken || pending > 0 || !clock.current) return;
    const examClock = clock.current;
    let cancelled = false;

    async function run({ url, duration }: Recording, said: SpokenAnswer[]) {
      const placed = said.map((answer) => ({
        ...answer,
        from: Math.min(duration, toExamTime(examClock, answer.from)),
        to: Math.min(duration, toExamTime(examClock, answer.to)),
      }));
      setAnswers(placed);
      setReview({ ...NO_REVIEW, status: "running" });

      const targets = [
        ...placed
          .filter((answer) => answer.to - answer.from >= MIN_ANSWER_MS)
          .map(({ id, text, from, to }) => ({ id, from, to, said: text, signal: null })),
        ...observations.flatMap(({ id, kind, from, to }) => {
          const signal = cameraSignalSchema.safeParse(kind);
          if (!signal.success) return [];
          const start = Math.max(0, from - AROUND_SIGNAL_MS);
          return [{ id, from: start, to: Math.min(duration, to + AROUND_SIGNAL_MS), said: null, signal: signal.data }];
        }),
      ];
      const video = await openRecording(url);
      const requests: Promise<void>[] = [];
      for (const { id, from, to, said: words, signal } of targets) {
        if (cancelled) break;
        const frames = await picturesAt(video, frameTimes(from, to), REVIEW_WIDTH);
        if (cancelled) break;
        requests.push(
          post("/api/finding", { language, frames, said: words, signal }).then((body) => {
            if (cancelled) return;
            const finding = findingSchema.safeParse(body);
            setReview((old) =>
              finding.success
                ? { ...old, findings: { ...old.findings, [id]: finding.data } }
                : { ...old, failed: old.failed + 1 },
            );
          }),
        );
      }
      await Promise.all(requests);
      video.removeAttribute("src");
      if (!cancelled) setReview((old) => ({ ...old, status: "done" }));
    }

    void run(recording, spoken);
    return () => {
      cancelled = true;
    };
  }, [attempt, language, observations, pending, recording, spoken]);

  const moments = useMemo(
    () => buildMoments(observations, answers, review.findings),
    [answers, observations, review.findings],
  );
  const reviewAgain = useCallback(() => setAttempt((old) => old + 1), []);

  return { report, recording, answers, moments, review, reset, reviewAgain };
}
