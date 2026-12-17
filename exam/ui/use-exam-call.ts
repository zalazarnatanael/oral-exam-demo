"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CLOSING_NOTE, CONTROL_NOTES, FINISH_TOOL, MAX_ANSWERS, TURN_DETECTION, type ControlNote } from "../prompts";
import { applyEvent, countAnswers, finishedTurns, hasPendingStudentTurn, type LiveTurn, type RealtimeEvent } from "../transcript";
import type { Exam, Turn } from "../types";

export type CallStatus = "idle" | "connecting" | "live" | "finishing";
export type CallError = "microphone" | "connection" | "missing_key" | "bad_request" | "invalid_key" | "no_credit" | "openai_error";

type ServerEvent = RealtimeEvent & { name?: string };

/** The last answer can still be on its way when the exam ends. */
const LAST_ANSWER_WAIT_MS = 5_000;
/** If the goodbye never plays, the exam still has to end. */
const GOODBYE_WAIT_MS = 8_000;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** When each answer was spoken, by turn id, as times of the day. */
export type SpeechTimes = Record<string, { from: number; to: number }>;

export function useExamCall(onFinish: (turns: Turn[], speech: SpeechTimes) => void, onFail: () => void) {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [examinerSpeaking, setExaminerSpeaking] = useState(false);
  /** True from the moment the model starts to prepare a message until its voice ends. */
  const [examinerBusy, setExaminerBusy] = useState(true);
  const [closing, setClosing] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [microphoneStream, setMicrophoneStream] = useState<MediaStream | null>(null);
  const [examinerStream, setExaminerStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<CallError | null>(null);

  const turnsRef = useRef<LiveTurn[]>([]);
  const speech = useRef<SpeechTimes>({});
  const connection = useRef<RTCPeerConnection | null>(null);
  const microphone = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const channelRef = useRef<RTCDataChannel | null>(null);
  const flow = useRef({ responding: false, speaking: false, goodbye: false, paused: false, interrupted: false });
  const goodbyeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const finishing = useRef(false);
  /** Changes on every start and hang-up, so that a slow step of an old call can notice it is stale. */
  const callId = useRef(0);

  const hangUp = useCallback(() => {
    callId.current += 1;
    clearTimeout(goodbyeTimer.current);
    microphone.current?.getTracks().forEach((track) => track.stop());
    connection.current?.close();
    if (audio.current) audio.current.srcObject = null;
    microphone.current = null;
    connection.current = null;
    audio.current = null;
    channelRef.current = null;
    setExaminerSpeaking(false);
    setMicrophoneStream(null);
    setExaminerStream(null);
  }, []);

  useEffect(() => hangUp, [hangUp]);

  const send = useCallback((event: object) => {
    if (channelRef.current?.readyState === "open") channelRef.current.send(JSON.stringify(event));
  }, []);

  const sendNote = useCallback(
    (text: string) => {
      const content = [{ type: "input_text", text }];
      send({ type: "conversation.item.create", item: { type: "message", role: "system", content } });
    },
    [send],
  );

  const fail = useCallback(
    (reason: CallError) => {
      hangUp();
      setError(reason);
      setStatus("idle");
      onFail();
    },
    [hangUp, onFail],
  );

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    const id = callId.current;
    setStatus("finishing");
    microphone.current?.getTracks().forEach((track) => (track.enabled = false));
    const deadline = Date.now() + LAST_ANSWER_WAIT_MS;
    while (hasPendingStudentTurn(turnsRef.current) && Date.now() < deadline) await pause(100);
    if (id !== callId.current) return;
    hangUp();
    setStatus("idle");
    onFinish(finishedTurns(turnsRef.current), speech.current);
  }, [hangUp, onFinish]);

  const silenceExaminer = useCallback(() => {
    flow.current.interrupted = true;
    if (flow.current.responding) send({ type: "response.cancel" });
    send({ type: "output_audio_buffer.clear" });
  }, [send]);

  const start = useCallback(
    async (exam: Exam) => {
      hangUp();
      const id = callId.current;
      const stale = () => id !== callId.current;
      finishing.current = false;
      turnsRef.current = [];
      speech.current = {};
      setTurns([]);
      flow.current = { responding: false, speaking: false, goodbye: false, paused: false, interrupted: false };
      setExaminerBusy(true);
      setClosing(false);
      setPaused(false);
      setMuted(false);
      setError(null);
      setStatus("connecting");

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        if (!stale()) fail("microphone");
        return;
      }
      if (stale()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      microphone.current = stream;
      setMicrophoneStream(stream);

      const peer = new RTCPeerConnection();
      connection.current = peer;
      const speaker = new Audio();
      speaker.autoplay = true;
      audio.current = speaker;
      peer.ontrack = (event) => {
        speaker.srcObject = event.streams[0];
        if (!stale()) setExaminerStream(event.streams[0]);
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === "failed" && !stale()) fail("connection");
      };
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));

      // Audio travels as media; everything else (text, tool calls) comes through this channel.
      const channel = peer.createDataChannel("oai-events");
      channelRef.current = channel;
      let closingNoteSent = false;
      const updateBusy = () => setExaminerBusy(flow.current.responding || flow.current.speaking);
      channel.onopen = () => {
        if (stale()) return;
        setStatus("live");
        send({ type: "response.create" });
      };
      channel.onmessage = (message) => {
        if (stale()) return;
        const event = JSON.parse(message.data) as ServerEvent;
        turnsRef.current = applyEvent(turnsRef.current, event);
        setTurns(turnsRef.current);

        if (event.type.startsWith("input_audio_buffer.speech_") && event.item_id) {
          const now = Date.now();
          speech.current[event.item_id] = { from: speech.current[event.item_id]?.from ?? now, to: now };
        }

        if (event.type === "response.created") {
          flow.current.responding = true;
          updateBusy();
          // The answer was already on its way when the student pressed pause.
          if (flow.current.paused) silenceExaminer();
        } else if (event.type === "response.done") {
          flow.current.responding = false;
          updateBusy();
        } else if (event.type === "output_audio_buffer.started") {
          flow.current.speaking = true;
          setExaminerSpeaking(true);
          updateBusy();
          if (flow.current.goodbye) {
            clearTimeout(goodbyeTimer.current);
            goodbyeTimer.current = setTimeout(() => void finish(), GOODBYE_WAIT_MS);
          }
        } else if (event.type === "output_audio_buffer.stopped" || event.type === "output_audio_buffer.cleared") {
          flow.current.speaking = false;
          setExaminerSpeaking(false);
          updateBusy();
          // A pause cut this message. It is said again later, so it does not close anything yet.
          if (flow.current.interrupted) return;
          const answers = countAnswers(turnsRef.current);
          if (flow.current.goodbye || answers >= MAX_ANSWERS) {
            void finish();
          } else if (answers === MAX_ANSWERS - 1 && !closingNoteSent) {
            closingNoteSent = true;
            sendNote(CLOSING_NOTE);
          }
        } else if (
          event.type === "response.function_call_arguments.done" &&
          event.name === FINISH_TOOL &&
          !flow.current.interrupted
        ) {
          // The tool call arrives before the goodbye ends playing: wait for the voice to stop.
          flow.current.goodbye = true;
          setClosing(true);
          goodbyeTimer.current = setTimeout(() => void finish(), flow.current.speaking ? GOODBYE_WAIT_MS : 1_500);
        } else if (event.type === "error") {
          console.error("[realtime]", message.data);
        }
      };

      try {
        const offer = await peer.createOffer();
        await peer.setLocalDescription(offer);
        const response = await fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sdp: offer.sdp, exam }),
        });
        if (stale()) return;
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: CallError } | null;
          return fail(body?.error ?? "openai_error");
        }
        await peer.setRemoteDescription({ type: "answer", sdp: await response.text() });
      } catch {
        if (!stale()) fail("connection");
      }
    },
    [fail, finish, hangUp, send, sendNote, silenceExaminer],
  );

  const cancel = useCallback(() => {
    hangUp();
    setStatus("idle");
  }, [hangUp]);

  const syncMicrophone = useCallback((enabled: boolean) => {
    microphone.current?.getAudioTracks().forEach((track) => (track.enabled = enabled));
  }, []);

  const toggleMute = useCallback(() => {
    if (flow.current.paused) return;
    syncMicrophone(muted);
    setMuted(!muted);
  }, [muted, syncMicrophone]);

  /** During a pause, what the student already said is kept, but the examiner does not answer it. */
  const togglePause = useCallback(() => {
    if (flow.current.goodbye) return;
    const pausing = !flow.current.paused;
    flow.current.paused = pausing;
    setPaused(pausing);
    syncMicrophone(!pausing && !muted);
    const turn_detection = { ...TURN_DETECTION, create_response: !pausing, interrupt_response: !pausing };
    send({ type: "session.update", session: { type: "realtime", audio: { input: { turn_detection } } } });

    if (pausing) {
      if (flow.current.responding || flow.current.speaking) silenceExaminer();
    } else if (flow.current.interrupted) {
      flow.current.interrupted = false;
      sendNote(CONTROL_NOTES.resume);
      send({ type: "response.create" });
    }
  }, [muted, send, sendNote, silenceExaminer, syncMicrophone]);

  const askAgain = useCallback(
    (note: Exclude<ControlNote, "resume">) => {
      const { responding, speaking, paused: isPaused, goodbye } = flow.current;
      if (responding || speaking || isPaused || goodbye) return;
      // Blocks a second click before the server confirms the first one.
      flow.current.responding = true;
      setExaminerBusy(true);
      sendNote(CONTROL_NOTES[note]);
      send({ type: "response.create" });
    },
    [send, sendNote],
  );

  return {
    status,
    turns,
    examinerSpeaking,
    examinerBusy,
    closing,
    paused,
    muted,
    microphoneStream,
    examinerStream,
    error,
    start,
    finish,
    cancel,
    toggleMute,
    togglePause,
    askAgain,
  };
}
