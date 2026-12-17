import { z } from "zod";

export const FRAMES_PER_CHECK = 3;

/**
 * A closed list on purpose: the model can only report things a person could see in the picture.
 * It has no field to talk about faces, emotions or whether the student is cheating.
 */
export const cameraSignalSchema = z.enum([
  "phone",
  "notes",
  "other_person",
  "looking_away",
  "not_visible",
  "camera_blocked",
]);
export type CameraSignal = z.infer<typeof cameraSignalSchema>;

/** Facts that the browser knows without any AI. */
export type BrowserSignal = "left_page" | "paused";

export const cameraCheckSchema = z.object({
  signals: z.array(z.object({ kind: cameraSignalSchema, frame: z.number().int().min(1).max(FRAMES_PER_CHECK) })),
});
export type CameraCheck = z.infer<typeof cameraCheckSchema>;

/** Times are milliseconds of the recording. Only camera signals have a picture. */
export type Observation = {
  id: string;
  kind: CameraSignal | BrowserSignal;
  from: number;
  to: number;
  image?: string;
  /** The recording stops during a pause, so a pause is one point with a length of its own. */
  pausedFor?: number;
};

/** `failed` matters: "nothing seen" and "could not look" are different things for a teacher. */
export type SupervisionReport = { observations: Observation[]; checked: number; failed: number; pending: number };
export const EMPTY_REPORT: SupervisionReport = { observations: [], checked: 0, failed: 0, pending: 0 };

/** The same signal in two checks in a row is one moment, not two. */
const SAME_MOMENT_MS = 15_000;

export function addObservation(list: Observation[], next: Observation): Observation[] {
  const same = list.find(
    (item) =>
      item.image !== undefined &&
      item.kind === next.kind &&
      next.from <= item.to + SAME_MOMENT_MS &&
      next.to >= item.from - SAME_MOMENT_MS,
  );
  const merged = same
    ? list.map((item) =>
        item === same ? { ...item, from: Math.min(item.from, next.from), to: Math.max(item.to, next.to) } : item,
      )
    : [...list, next];
  // Checks can come back out of order.
  return merged.toSorted((a, b) => a.from - b.from);
}

/** The recording skips the pauses, so a time of the day has to be translated to a time of the video. */
export type ExamClock = { startedAt: number; pauses: { from: number; to: number | null }[] };

export function toExamTime(clock: ExamClock, time: number): number {
  const paused = clock.pauses.reduce(
    (total, pause) => total + Math.max(0, Math.min(pause.to ?? time, time) - pause.from),
    0,
  );
  return Math.max(0, time - clock.startedAt - paused);
}

export const MAX_REVIEW_FRAMES = 8;

/** The second look, after the exam: more pictures of one moment, and what the student was saying. */
export const findingSchema = z.object({
  strength: z.enum(["none", "possible", "strong"]),
  whatIsVisible: z.string(),
  otherExplanation: z.string(),
});
export type Finding = z.infer<typeof findingSchema>;

/** A student's answer, placed in the recording. */
export type SpokenAnswer = { id: string; text: string; from: number; to: number };

export type Moment = Omit<Observation, "kind"> & { kind: Observation["kind"] | "answer"; finding: Finding | null };

/** An answer becomes a moment only if the second look found something in it. */
export function buildMoments(
  observations: Observation[],
  answers: SpokenAnswer[],
  findings: Record<string, Finding>,
): Moment[] {
  const seen = observations.map((item) => ({ ...item, finding: findings[item.id] ?? null }));
  const suspicious = answers.flatMap(({ id, from, to }) => {
    const finding = findings[id];
    return finding && finding.strength !== "none" ? [{ id, kind: "answer" as const, from, to, finding }] : [];
  });
  return [...seen, ...suspicious].toSorted((a, b) => a.from - b.from);
}

/** Times spread evenly inside a window, without its exact edges. */
export function frameTimes(from: number, to: number): number[] {
  const step = (to - from) / MAX_REVIEW_FRAMES;
  return Array.from({ length: MAX_REVIEW_FRAMES }, (_, index) => from + step * (index + 0.5));
}

export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1_000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
