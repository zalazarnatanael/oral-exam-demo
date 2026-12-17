import type { Turn } from "./types";

export type LiveTurn = Turn & { done: boolean };

/** The subset of Realtime server events that the transcript needs. */
export type RealtimeEvent = {
  type: string;
  item_id?: string;
  previous_item_id?: string | null;
  delta?: string;
  transcript?: string;
  item?: { id?: string; type?: string; role?: string };
};

function upsert(turns: LiveTurn[], id: string, role: Turn["role"], change: (turn: LiveTurn) => LiveTurn) {
  const exists = turns.some((turn) => turn.id === id);
  const base = exists ? turns : [...turns, { id, role, text: "", done: false }];
  return base.map((turn) => (turn.id === id ? change(turn) : turn));
}

/**
 * The student's words are transcribed separately and often arrive after the examiner started to
 * answer. The position comes from `conversation.item.added`, not from the order of the text.
 */
export function applyEvent(turns: LiveTurn[], event: RealtimeEvent): LiveTurn[] {
  switch (event.type) {
    case "conversation.item.added": {
      const { id, type, role } = event.item ?? {};
      if (!id || type !== "message" || (role !== "user" && role !== "assistant")) return turns;
      if (turns.some((turn) => turn.id === id)) return turns;
      const turn: LiveTurn = { id, role: role === "user" ? "student" : "examiner", text: "", done: false };
      const previous = turns.findIndex((item) => item.id === event.previous_item_id);
      if (previous === -1) return [...turns, turn];
      return [...turns.slice(0, previous + 1), turn, ...turns.slice(previous + 1)];
    }
    case "response.output_audio_transcript.delta":
    case "conversation.item.input_audio_transcription.delta": {
      if (!event.item_id) return turns;
      const role = event.type.startsWith("response") ? "examiner" : "student";
      return upsert(turns, event.item_id, role, (turn) => ({ ...turn, text: turn.text + (event.delta ?? "") }));
    }
    case "response.output_audio_transcript.done":
    case "conversation.item.input_audio_transcription.completed": {
      if (!event.item_id) return turns;
      const role = event.type.startsWith("response") ? "examiner" : "student";
      return upsert(turns, event.item_id, role, (turn) => ({
        ...turn,
        text: event.transcript ?? turn.text,
        done: true,
      }));
    }
    case "conversation.item.input_audio_transcription.failed":
      return event.item_id
        ? upsert(turns, event.item_id, "student", (turn) => ({ ...turn, done: true }))
        : turns;
    default:
      return turns;
  }
}

export function hasPendingStudentTurn(turns: LiveTurn[]): boolean {
  return turns.some((turn) => turn.role === "student" && !turn.done);
}

export function finishedTurns(turns: LiveTurn[]): Turn[] {
  return turns
    .filter((turn) => turn.text.trim() !== "")
    .map(({ id, role, text }) => ({ id, role, text: text.trim() }));
}

/** Noise can open a student turn that ends without words. */
function isSilent(turn: LiveTurn): boolean {
  return turn.done && turn.text.trim() === "";
}

export function visibleTurns(turns: LiveTurn[]): LiveTurn[] {
  return turns.filter((turn) => !isSilent(turn));
}

export function countAnswers(turns: LiveTurn[]): number {
  return turns.filter((turn) => turn.role === "student" && !isSilent(turn)).length;
}
