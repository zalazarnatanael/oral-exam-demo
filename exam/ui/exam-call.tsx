"use client";

import { useEffect, useRef } from "react";
import { visibleTurns } from "../transcript";
import type { Criterion } from "../types";
import { CameraPreview } from "./camera-preview";
import { MicrophoneMeter } from "./microphone-meter";
import type { Texts } from "./texts";
import { TranscriptView } from "./transcript-view";
import { VoiceBars } from "./voice-bars";
import type { useExamCall } from "./use-exam-call";

type Props = {
  t: Texts;
  criteria: Criterion[];
  call: ReturnType<typeof useExamCall>;
  supervised: boolean;
  camera: MediaStream | null;
  cameraUnavailable: boolean;
  onRetry: () => void;
  onCancel: () => void;
};

export function ExamCall(props: Props) {
  const { t, criteria, call, supervised, camera, cameraUnavailable, onRetry, onCancel } = props;
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces on purpose: Chrome returns a promise here, and an effect may only return a clean-up.
    void end.current?.scrollIntoView({ block: "nearest" });
  }, [call.turns]);

  if (call.error) {
    return (
      <div role="alert" className="max-w-xl rounded-xl border border-warning bg-surface p-6">
        <p>{t.errors[call.error]}</p>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onRetry} className="button-primary">{t.retry}</button>
          <button type="button" onClick={onCancel} className="button-secondary">{t.cancel}</button>
        </div>
      </div>
    );
  }

  const turns = visibleTurns(call.turns);
  const live = call.status === "live";
  const listening = live && !call.paused && !call.muted;
  const canAskAgain = live && !call.paused && !call.examinerBusy && !call.closing;

  function statusMessage(): string {
    if (call.status === "finishing") return t.finishing;
    if (!live) return t.connecting;
    if (call.paused) return t.paused;
    if (call.examinerSpeaking) return t.examinerSpeaking;
    if (call.examinerBusy) return t.thinking;
    return call.muted ? t.microphoneOff : t.listening;
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[2fr_3fr]">
      <div className="h-fit space-y-6 lg:sticky lg:top-6">
      <section className="rounded-xl bg-ink p-6 text-white">
        <VoiceBars
          speaker={!live || call.paused ? "none" : call.examinerSpeaking ? "examiner" : "student"}
          microphone={call.microphoneStream}
        />
        <p aria-live="polite" className="mt-2 text-lg font-medium">{statusMessage()}</p>
        {live && call.microphoneStream && (
          <div className="mt-6 space-y-2">
            <p className="flex items-center gap-2 text-sm font-medium">
              <span aria-hidden className={`size-2.5 rounded-full ${listening ? "bg-recording" : "bg-white/40"}`} />
              {call.paused ? t.microphonePaused : call.muted ? t.microphoneMuted : t.microphoneOn}
            </p>
            <MicrophoneMeter stream={call.microphoneStream} />
            <p className="text-sm text-white/75">{supervised && !cameraUnavailable ? t.audioNoticeRecorded : t.audioNotice}</p>
          </div>
        )}
        {supervised && (
          <div className="mt-6 space-y-2">
            {camera && <CameraPreview stream={camera} label={t.cameraPreview} />}
            <p className="flex items-center gap-2 text-sm font-medium">
              <span aria-hidden className={`size-2.5 rounded-full ${camera && live && !call.paused ? "bg-recording" : "bg-white/40"}`} />
              {cameraUnavailable ? t.cameraMissing : call.paused ? t.cameraPaused : t.cameraOn}
            </p>
            <p className="text-sm text-white/75">{t.cameraNotice}</p>
          </div>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" disabled={!canAskAgain} onClick={() => call.askAgain("repeat")} className="button-on-dark">
            {t.repeat}
          </button>
          <button type="button" disabled={!canAskAgain} onClick={() => call.askAgain("rephrase")} className="button-on-dark">
            {t.rephrase}
          </button>
          <button type="button" disabled={!live || call.closing} onClick={call.togglePause} className="button-on-dark">
            {call.paused ? t.resume : t.pause}
          </button>
          <button type="button" disabled={!live || call.paused} onClick={call.toggleMute} className="button-on-dark">
            {call.muted ? t.unmute : t.mute}
          </button>
          <button type="button" disabled={!live} onClick={() => void call.finish()} className="button-primary">
            {t.finish}
          </button>
          <button type="button" onClick={onCancel} className="button-on-dark">{t.cancel}</button>
        </div>
      </section>
      <section aria-labelledby="evaluated-title">
        <h2 id="evaluated-title" className="font-semibold">{t.evaluated}</h2>
        <dl className="mt-3 space-y-3">
          {criteria.map((criterion) => (
            <div key={criterion.id} className="border-l-2 border-accent pl-3">
              <dt className="text-sm font-semibold">{criterion.name}</dt>
              <dd className="text-sm text-muted">{criterion.description}</dd>
            </div>
          ))}
        </dl>
      </section>
      </div>
      <section aria-label={t.transcript} className="max-h-[60vh] overflow-y-auto">
        {turns.length === 0 ? (
          <p className="text-muted">{t.emptyTranscript}</p>
        ) : (
          <TranscriptView t={t} turns={turns} />
        )}
        <div ref={end} />
      </section>
    </div>
  );
}
