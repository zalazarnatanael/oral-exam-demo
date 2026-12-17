// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXAM } from "@/testing/openai";
import { CLOSING_NOTE, CONTROL_NOTES, FINISH_TOOL, MAX_ANSWERS } from "../prompts";
import { useExamCall } from "./use-exam-call";

type Sent = { type: string; item?: { content: { text: string }[] }; session?: unknown };

class FakePeer {
  static last: FakePeer;
  connectionState = "new";
  onconnectionstatechange = () => {};
  ontrack = () => {};
  closed = false;
  sent: Sent[] = [];
  channel = {
    readyState: "open",
    onopen: () => {},
    onmessage: (message: { data: string }) => void message,
    send: (text: string) => void this.sent.push(JSON.parse(text)),
  };
  constructor() {
    FakePeer.last = this;
  }
  addTrack() {}
  createDataChannel = () => this.channel;
  createOffer = async () => ({ sdp: "offer" });
  setLocalDescription = async () => {};
  setRemoteDescription = async () => {};
  close() {
    this.closed = true;
  }
}

const track = { enabled: true, stop: vi.fn() };
const getUserMedia = vi.fn();
const onFinish = vi.fn();
const onFail = vi.fn();

const types = () => FakePeer.last.sent.map((event) => event.type);
const notes = () => FakePeer.last.sent.flatMap((event) => event.item?.content.map((part) => part.text) ?? []);
const receive = (...events: object[]) =>
  act(async () => events.forEach((event) => FakePeer.last.channel.onmessage({ data: JSON.stringify(event) })));

const examinerSpeaks = () => receive({ type: "response.created" }, { type: "output_audio_buffer.started" });
const examinerStops = () => receive({ type: "response.done" }, { type: "output_audio_buffer.stopped" });
const studentSays = (id: string, transcript: string) =>
  receive(
    { type: "input_audio_buffer.speech_started", item_id: id },
    { type: "input_audio_buffer.speech_stopped", item_id: id },
    { type: "conversation.item.added", item: { id, type: "message", role: "user" } },
    { type: "conversation.item.input_audio_transcription.completed", item_id: id, transcript },
  );

async function startCall() {
  const hook = renderHook(() => useExamCall(onFinish, onFail));
  await act(() => hook.result.current.start(EXAM));
  await act(async () => FakePeer.last.channel.onopen());
  return hook.result;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  track.enabled = true;
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  getUserMedia.mockResolvedValue(stream);
  vi.stubGlobal("RTCPeerConnection", FakePeer);
  vi.stubGlobal("fetch", vi.fn(async () => new Response("answer")));
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("start", () => {
  it("goes live and asks the examiner to speak first", async () => {
    const call = await startCall();
    expect(call.current.status).toBe("live");
    expect(types()).toEqual(["response.create"]);
  });

  it("explains that the microphone was refused", async () => {
    getUserMedia.mockRejectedValue(new Error("denied"));
    const { result } = renderHook(() => useExamCall(onFinish, onFail));
    await act(() => result.current.start(EXAM));
    expect(result.current.error).toBe("microphone");
    expect(onFail).toHaveBeenCalledOnce();
  });

  it("shows the reason of the server and turns the microphone off", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "no_credit" }, { status: 502 })));
    const { result } = renderHook(() => useExamCall(onFinish, onFail));
    await act(() => result.current.start(EXAM));
    expect(result.current.error).toBe("no_credit");
    expect(track.stop).toHaveBeenCalled();
  });
});

describe("controls", () => {
  it.each(["repeat", "rephrase"] as const)("%s works only when it is the student's turn", async (note) => {
    const call = await startCall();
    await examinerSpeaks();
    act(() => call.current.askAgain(note));
    expect(notes()).toEqual([]);
    await examinerStops();
    act(() => call.current.askAgain(note));
    act(() => call.current.askAgain(note));
    expect(notes()).toEqual([CONTROL_NOTES[note]]);
  });

  it("a pause cuts the examiner, and resuming says the message again", async () => {
    const call = await startCall();
    await examinerSpeaks();
    act(() => call.current.togglePause());
    expect(track.enabled).toBe(false);
    expect(types()).toContain("response.cancel");
    act(() => call.current.togglePause());
    expect(track.enabled).toBe(true);
    expect(notes()).toEqual([CONTROL_NOTES.resume]);
  });

  it("a pause on the student's turn does not repeat anything", async () => {
    const call = await startCall();
    await examinerSpeaks();
    await examinerStops();
    act(() => call.current.togglePause());
    act(() => call.current.togglePause());
    expect(notes()).toEqual([]);
  });

  it("resuming does not unmute a student who was muted", async () => {
    const call = await startCall();
    act(() => call.current.toggleMute());
    act(() => call.current.togglePause());
    act(() => call.current.togglePause());
    expect(track.enabled).toBe(false);
  });
});

describe("the end of the exam", () => {
  it("waits for the goodbye to be heard", async () => {
    await startCall();
    await examinerSpeaks();
    await receive({ type: "response.function_call_arguments.done", name: FINISH_TOOL });
    expect(onFinish).not.toHaveBeenCalled();
    await examinerStops();
    expect(onFinish).toHaveBeenCalledOnce();
    expect(FakePeer.last.closed).toBe(true);
  });

  it("ends anyway if the goodbye never plays", async () => {
    await startCall();
    await receive({ type: "response.function_call_arguments.done", name: FINISH_TOOL });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it("warns before the last answer and then closes, even if the model does not", async () => {
    await startCall();
    for (let answer = 1; answer <= MAX_ANSWERS; answer++) {
      expect(onFinish).not.toHaveBeenCalled();
      await studentSays(`a${answer}`, "Una respuesta");
      await examinerSpeaks();
      await examinerStops();
    }
    expect(notes()).toEqual([CLOSING_NOTE]);
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it("waits for the text of the last answer, and gives its times", async () => {
    const call = await startCall();
    await receive(
      { type: "input_audio_buffer.speech_started", item_id: "a" },
      { type: "conversation.item.added", item: { id: "a", type: "message", role: "user" } },
    );
    act(() => void call.current.finish());
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(onFinish).not.toHaveBeenCalled();
    await receive({
      type: "conversation.item.input_audio_transcription.completed",
      item_id: "a",
      transcript: "Última idea",
    });
    await act(() => vi.advanceTimersByTimeAsync(200));
    const [turns, speech] = onFinish.mock.calls[0];
    expect(turns).toEqual([{ id: "a", role: "student", text: "Última idea" }]);
    expect(speech).toHaveProperty("a");
  });

  it("a cancelled exam does not reach the review", async () => {
    const call = await startCall();
    act(() => call.current.cancel());
    await studentSays("a", "Tarde");
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(onFinish).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalled();
  });
});
