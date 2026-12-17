import type { Turn } from "../types";
import type { Texts } from "./texts";

export function TranscriptView({ t, turns }: { t: Texts; turns: Turn[] }) {
  return (
    <ol className="space-y-4">
      {turns.map((turn) => (
        <li key={turn.id} className={turn.role === "student" ? "border-l-2 border-accent pl-4" : "pl-[18px]"}>
          <p className="text-xs font-semibold text-muted">{turn.role === "student" ? t.student : t.examiner}</p>
          <p className="leading-relaxed">{turn.text || <span className="text-muted">{t.transcribing}</span>}</p>
        </li>
      ))}
    </ol>
  );
}
