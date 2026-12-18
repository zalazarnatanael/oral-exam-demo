"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { formatTime, type Moment, type SpokenAnswer } from "../supervision";
import { findLength } from "./recording";
import type { Texts } from "./texts";
import type { Supervision } from "./use-supervision";

type Decision = "confirmed" | "dismissed";
type Props = { t: Texts; supervision: Supervision; cameraUnavailable: boolean };

const MARK: Record<"strong" | "possible" | "none" | "unreviewed", string> = {
  strong: "h-10 bg-warning",
  possible: "h-7 border-2 border-warning bg-surface",
  none: "h-4 bg-muted",
  unreviewed: "h-4 bg-muted",
};

const strengthOf = (moment: Moment) => moment.finding?.strength ?? "unreviewed";
const isFact = (moment: Moment) => moment.kind === "left_page" || moment.kind === "paused";

export function SupervisionReview({ t, supervision, cameraUnavailable }: Props) {
  const { report, recording, answers, moments, review, reviewAgain } = supervision;
  const [decisions, setDecisions] = useState<Record<string, Decision | undefined>>({});
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (recording && video.current) void findLength(video.current);
  }, [recording]);

  function seek(ms: number) {
    if (video.current) video.current.currentTime = ms / 1_000;
  }

  function watchFrom(ms: number) {
    if (!video.current) return;
    seek(ms);
    void video.current.play().catch(() => undefined);
    video.current.scrollIntoView({ block: "nearest" });
  }

  const nameOf = (moment: Moment) => (moment.kind === "answer" ? t.answerMoment : t.signals[moment.kind]);
  const working = recording !== null && review.status !== "done";

  return (
    <section aria-labelledby="supervision-title" className="mb-10">
      <h2 id="supervision-title" className="text-xl font-semibold tracking-tight">{t.supervisionTitle}</h2>
      <p className="mt-1 text-sm text-muted">{t.supervisionNote}</p>
      {cameraUnavailable && <p className="mt-3 text-sm font-medium text-warning">{t.cameraUnavailable}</p>}

      {recording && (
        <>
          <video
            ref={video}
            src={recording.url}
            aria-label={t.recording}
            controls
            playsInline
            className="mt-4 aspect-[4/3] w-full rounded-xl bg-black"
          />
          <Timeline
            t={t}
            video={video}
            duration={recording.duration}
            answers={answers}
            moments={moments}
            decisions={decisions}
            nameOf={nameOf}
            onSeek={seek}
            onWatch={watchFrom}
          />
          <div className="mt-1 flex justify-between text-xs tabular-nums text-muted">
            <span>0:00</span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-4 rounded-full bg-accent" />
              {t.answersOnTimeline}
            </span>
            <span>{formatTime(recording.duration)}</span>
          </div>
        </>
      )}

      {working && <p role="status" className="mt-4 text-sm text-muted">{t.reviewing}</p>}
      {report.failed > 0 && (
        <p className="mt-3 text-sm font-medium text-warning">
          {t.checksFailed}: {report.failed} / {report.checked + report.failed}
        </p>
      )}
      {review.status === "done" && review.failed > 0 && (
        <div className="mt-3 flex items-center gap-4">
          <p className="text-sm font-medium text-warning">{t.findingsFailed}: {review.failed}</p>
          <button type="button" onClick={reviewAgain} className="button-secondary">{t.analyzeAgain}</button>
        </div>
      )}
      {moments.length === 0 && !working && (
        <p className="mt-4">{report.checked > 0 ? t.nothingObserved : t.nothingChecked}</p>
      )}

      {moments.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {moments.map((moment) => (
            <MomentRow
              key={moment.id}
              t={t}
              moment={moment}
              name={nameOf(moment)}
              decision={decisions[moment.id]}
              canWatch={recording !== null}
              onWatch={() => watchFrom(moment.from)}
              onDecide={(decision) =>
                // From the previous state: two clicks before a render must not undo each other.
                setDecisions((previous) => ({
                  ...previous,
                  [moment.id]: previous[moment.id] === decision ? undefined : decision,
                }))
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}

type TimelineProps = {
  t: Texts;
  video: RefObject<HTMLVideoElement | null>;
  duration: number;
  answers: SpokenAnswer[];
  moments: Moment[];
  decisions: Record<string, Decision | undefined>;
  nameOf: (moment: Moment) => string;
  onSeek: (ms: number) => void;
  onWatch: (ms: number) => void;
};

function Timeline({ t, video, duration, answers, moments, decisions, nameOf, onSeek, onWatch }: TimelineProps) {
  const [position, setPosition] = useState(0);
  const percent = (ms: number) => `${Math.min(100, (ms / Math.max(1, duration)) * 100)}%`;

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    const follow = () => setPosition(player.currentTime * 1_000);
    player.addEventListener("timeupdate", follow);
    return () => player.removeEventListener("timeupdate", follow);
  }, [video]);

  return (
    <div role="group" aria-label={t.timeline} className="relative mt-4 h-16">
      <div className="absolute inset-x-0 bottom-2 h-2 rounded-full bg-line" />
      {answers.map((answer) => (
        <div
          key={answer.id}
          className="absolute bottom-2 h-2 rounded-full bg-accent"
          style={{ left: percent(answer.from), width: percent(answer.to - answer.from) }}
        />
      ))}
      {/* A real slider, invisible: it brings drag, touch and arrow keys. The wider box makes up for the
          thumb, whose center never reaches the edges of the input. */}
      <input
        type="range"
        aria-label={t.position}
        aria-valuetext={formatTime(position)}
        min={0}
        max={Math.round(duration)}
        step={100}
        value={Math.min(position, duration)}
        onChange={(event) => {
          const ms = Number(event.target.value);
          setPosition(ms);
          onSeek(ms);
        }}
        className="peer absolute -left-2 bottom-0 h-6 w-[calc(100%+1rem)] cursor-grab opacity-0 active:cursor-grabbing"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-0 h-6 w-1.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-canvas peer-focus-visible:ring-accent"
        style={{ left: percent(position) }}
      />
      {moments.map((moment) => (
        <button
          key={moment.id}
          type="button"
          title={`${formatTime(moment.from)} ${nameOf(moment)}`}
          aria-label={`${t.seeAt} ${formatTime(moment.from)}: ${nameOf(moment)}`}
          onClick={() => onWatch(moment.from)}
          className={`absolute bottom-6 w-3 -translate-x-1/2 cursor-pointer rounded-full ${MARK[strengthOf(moment)]} ${
            decisions[moment.id] === "dismissed" ? "opacity-25" : ""
          }`}
          style={{ left: percent(moment.from) }}
        />
      ))}
    </div>
  );
}

type RowProps = {
  t: Texts;
  moment: Moment;
  name: string;
  decision: Decision | undefined;
  canWatch: boolean;
  onWatch: () => void;
  onDecide: (decision: Decision) => void;
};

function MomentRow({ t, moment, name, decision, canWatch, onWatch, onDecide }: RowProps) {
  const { finding, image, from, to, pausedFor } = moment;
  const strength = strengthOf(moment);
  const time = formatTime(to) === formatTime(from) ? formatTime(from) : `${formatTime(from)} – ${formatTime(to)}`;

  return (
    <li className={`flex gap-4 py-4 ${decision === "dismissed" ? "opacity-60" : ""}`}>
      {image && (
        // A data URL from memory: there is nothing for next/image to optimize.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="h-fit w-32 rounded-lg" />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {name}
          {pausedFor !== undefined && ` (${formatTime(pausedFor)})`}
        </p>
        {!isFact(moment) && (
          <p className={`text-sm ${strength === "strong" || strength === "possible" ? "font-medium text-warning" : "text-muted"}`}>
            {t.strength[strength]}
          </p>
        )}
        {finding && (
          <>
            <p className="mt-1 text-sm leading-relaxed">{finding.whatIsVisible}</p>
            {strength !== "none" && (
              <p className="mt-1 text-sm leading-relaxed text-muted">{t.otherExplanation}: {finding.otherExplanation}</p>
            )}
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {canWatch ? (
            <button type="button" onClick={onWatch} className="button-secondary tabular-nums">▶ {time}</button>
          ) : (
            <span className="self-center text-sm tabular-nums text-muted">{time}</span>
          )}
          {(["confirmed", "dismissed"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={decision === option}
              onClick={() => onDecide(option)}
              className="button-secondary aria-pressed:border-accent aria-pressed:text-accent"
            >
              {option === "confirmed" ? t.confirm : t.dismiss}
            </button>
          ))}
        </div>
      </div>
    </li>
  );
}
