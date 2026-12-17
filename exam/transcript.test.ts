import { describe, expect, it } from "vitest";
import { applyEvent, countAnswers, finishedTurns, hasPendingStudentTurn, visibleTurns, type LiveTurn, type RealtimeEvent } from "./transcript";

const run = (events: RealtimeEvent[]) => events.reduce(applyEvent, [] as LiveTurn[]);

const added = (id: string, role: string, previous: string | null): RealtimeEvent => ({
  type: "conversation.item.added",
  previous_item_id: previous,
  item: { id, type: "message", role },
});

describe("applyEvent", () => {
  it("keeps the order of the conversation when the student's text arrives late", () => {
    const turns = run([
      added("q1", "assistant", null),
      added("a1", "user", "q1"),
      added("q2", "assistant", "a1"),
      { type: "response.output_audio_transcript.done", item_id: "q2", transcript: "And then?" },
      { type: "conversation.item.input_audio_transcription.completed", item_id: "a1", transcript: "I used S3." },
      { type: "response.output_audio_transcript.done", item_id: "q1", transcript: "How?" },
    ]);
    expect(finishedTurns(turns).map((turn) => turn.text)).toEqual(["How?", "I used S3.", "And then?"]);
  });

  it("replaces the partial text with the final one", () => {
    const turns = run([
      added("a1", "user", null),
      { type: "conversation.item.input_audio_transcription.delta", item_id: "a1", delta: "I use" },
      { type: "conversation.item.input_audio_transcription.completed", item_id: "a1", transcript: "I used S3." },
    ]);
    expect(turns).toEqual([{ id: "a1", role: "student", text: "I used S3.", done: true }]);
  });

  it("knows when an answer is still being transcribed", () => {
    const pending = run([added("a1", "user", null)]);
    expect(hasPendingStudentTurn(pending)).toBe(true);
    const failed = applyEvent(pending, {
      type: "conversation.item.input_audio_transcription.failed",
      item_id: "a1",
    });
    expect(hasPendingStudentTurn(failed)).toBe(false);
    expect(finishedTurns(failed)).toEqual([]);
  });

  it("counts an answer before its text arrives, and does not count notes from the app", () => {
    const turns = run([added("q1", "assistant", null), added("n1", "system", "q1"), added("a1", "user", "n1")]);
    expect(countAnswers(turns)).toBe(1);
  });

  it("hides and does not count a turn that was only noise", () => {
    const turns = run([
      added("a1", "user", null),
      { type: "conversation.item.input_audio_transcription.completed", item_id: "a1", transcript: " " },
      added("a2", "user", "a1"),
    ]);
    expect(visibleTurns(turns).map((turn) => turn.id)).toEqual(["a2"]);
    expect(countAnswers(turns)).toBe(1);
  });

  it("ignores tool calls", () => {
    expect(run([{ type: "conversation.item.added", item: { id: "f1", type: "function_call" } }])).toEqual([]);
  });
});
