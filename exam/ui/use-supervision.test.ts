// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PICTURE } from "@/testing/openai";
import { useSupervision } from "./use-supervision";

vi.mock("./recording", () => ({
  takePicture: () => PICTURE,
  openRecording: async () => document.createElement("video"),
  picturesAt: async (_: unknown, times: number[]) => times.map(() => PICTURE),
}));

class FakeRecorder {
  state = "inactive";
  mimeType = "video/webm";
  ondataavailable = (event: { data: Blob }) => void event;
  onstop = () => {};
  start = () => void (this.state = "recording");
  pause = () => void (this.state = "paused");
  resume = () => void (this.state = "recording");
  stop = () => {
    this.state = "inactive";
    this.onstop();
  };
}

const stream = { getVideoTracks: () => [], getAudioTracks: () => [] } as unknown as MediaStream;
type Options = Parameters<typeof useSupervision>[0];
const LIVE: Options = {
  language: "es",
  camera: stream,
  microphone: stream,
  examiner: stream,
  live: true,
  watching: true,
  paused: false,
  spoken: null,
};
const PAUSED: Options = { ...LIVE, watching: false, paused: true };
const OVER: Options = { ...LIVE, live: false, watching: false, camera: null, microphone: null, examiner: null };

const network = vi.fn();
const bodiesTo = (path: string) =>
  network.mock.calls.filter(([url]) => url === path).map(([, init]) => JSON.parse(init.body));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function watch() {
  return renderHook((options: Options) => useSupervision(options), { initialProps: LIVE });
}

beforeEach(() => {
  vi.useFakeTimers();
  network.mockReset();
  network.mockImplementation(async (url: string) =>
    Response.json(
      url === "/api/observe"
        ? { signals: [] }
        : { strength: "possible", whatIsVisible: "Mira a un lado", otherExplanation: "Piensa" },
    ),
  );
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("MediaStream", class {});
  vi.stubGlobal(
    "AudioContext",
    class {
      createMediaStreamDestination = () => ({ stream });
      createMediaStreamSource = () => ({ connect: () => {} });
      close = async () => {};
    },
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  URL.createObjectURL = () => "blob:exam";
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("during the exam", () => {
  it("sends three pictures together, every nine seconds", async () => {
    watch();
    await wait(8_000);
    expect(bodiesTo("/api/observe")).toHaveLength(0);
    await wait(1_000);
    expect(bodiesTo("/api/observe")).toEqual([{ frames: [PICTURE, PICTURE, PICTURE] }]);
  });

  it("places a signal at the time of its picture", async () => {
    network.mockImplementation(async () => Response.json({ signals: [{ kind: "phone", frame: 2 }] }));
    const { result } = watch();
    await wait(9_000);
    expect(result.current.moments).toMatchObject([{ kind: "phone", from: 6_000, image: PICTURE }]);
  });

  it("counts a failed check instead of saying that everything was fine", async () => {
    network.mockImplementation(async () => new Response(null, { status: 502 }));
    const { result } = watch();
    await wait(9_000);
    expect(result.current.report).toMatchObject({ checked: 0, failed: 1, pending: 0 });
  });

  it("notes how long the student left the page", async () => {
    const { result } = watch();
    await wait(1_000);
    act(() => void window.dispatchEvent(new Event("blur")));
    await wait(4_000);
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(result.current.moments).toMatchObject([{ kind: "left_page", from: 1_000, to: 5_000 }]);
  });

  it("takes no pictures during a pause, and notes the pause", async () => {
    const { result, rerender } = watch();
    await wait(2_000);
    rerender(PAUSED);
    await wait(30_000);
    expect(network).not.toHaveBeenCalled();
    rerender(LIVE);
    expect(result.current.moments).toMatchObject([{ kind: "paused", from: 2_000, pausedFor: 30_000 }]);
  });

  it("ignores a check from an exam that was cancelled", async () => {
    let answer: (response: Response) => void = () => {};
    network.mockImplementation(() => new Promise<Response>((resolve) => (answer = resolve)));
    const { result } = watch();
    await wait(9_000);
    act(() => result.current.reset());
    await act(async () => answer(Response.json({ signals: [{ kind: "phone", frame: 1 }] })));
    expect(result.current.moments).toEqual([]);
  });
});

describe("after the exam", () => {
  /** 2 s of exam, 10 s of pause, 8 more seconds of exam; the student answers during the last 5. */
  async function wholeExam() {
    const startedAt = Date.now();
    const hook = watch();
    await wait(2_000);
    hook.rerender(PAUSED);
    await wait(10_000);
    hook.rerender(LIVE);
    await wait(8_000);
    const spoken = [{ id: "a1", text: "Mi respuesta", from: startedAt + 15_000, to: startedAt + 20_000 }];
    hook.rerender({ ...OVER, spoken });
    await wait(0);
    return hook.result;
  }

  it("places the answer in the video, which does not have the pause", async () => {
    const result = await wholeExam();
    expect(result.current.recording).toEqual({ url: "blob:exam", duration: 10_000 });
    expect(result.current.answers).toMatchObject([{ id: "a1", from: 5_000, to: 10_000 }]);
  });

  it("looks at each answer again and marks the suspicious one", async () => {
    const result = await wholeExam();
    expect(bodiesTo("/api/finding")).toMatchObject([{ language: "es", said: "Mi respuesta", signal: null }]);
    expect(result.current.review.status).toBe("done");
    expect(result.current.moments.at(-1)).toMatchObject({ kind: "answer", finding: { strength: "possible" } });
  });

  it("lets the teacher try again after a failure", async () => {
    network.mockImplementation(async () => new Response(null, { status: 502 }));
    const result = await wholeExam();
    expect(result.current.review).toMatchObject({ status: "done", failed: 1 });
    network.mockImplementation(async () =>
      Response.json({ strength: "none", whatIsVisible: "", otherExplanation: "" }),
    );
    act(() => result.current.reviewAgain());
    await wait(0);
    expect(result.current.review).toMatchObject({ status: "done", failed: 0 });
  });

  it("deletes the recording when another exam starts", async () => {
    const result = await wholeExam();
    act(() => result.current.reset());
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:exam");
    expect(result.current.recording).toBeNull();
  });
});
