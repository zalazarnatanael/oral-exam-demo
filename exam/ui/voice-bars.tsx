"use client";

import { useRef } from "react";
import { useAnalyser } from "./use-analyser";

/** Limits of the 7 bars in Hz. They cover the voice, from its lowest tone to the consonants. */
const BANDS = [80, 180, 320, 550, 900, 1_500, 2_500, 4_500];
const RESTING_HEIGHT = 0.12;

type Props = { speaker: "examiner" | "student" | "none"; microphone: MediaStream | null };

/** The examiner's bars are a CSS animation. The student's bars follow their real voice. */
export function VoiceBars({ speaker, microphone }: Props) {
  const container = useRef<HTMLDivElement>(null);

  useAnalyser(speaker === "student" ? microphone : null, (analyser) => {
    const levels = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(levels);
    const hertzPerLevel = analyser.context.sampleRate / analyser.fftSize;
    Array.from(container.current?.children ?? []).forEach((bar, index) => {
      const band = levels.slice(
        Math.floor(BANDS[index] / hertzPerLevel),
        Math.ceil(BANDS[index + 1] / hertzPerLevel),
      );
      const height = RESTING_HEIGHT + (1 - RESTING_HEIGHT) * (Math.max(...band) / 255);
      (bar as HTMLElement).style.transform = `scaleY(${height})`;
    });
  });

  return (
    <div ref={container} key={speaker} data-speaker={speaker} aria-hidden className="flex h-24 items-center gap-1.5">
      {BANDS.slice(1).map((band, index) => (
        <span key={band} className="voice-bar" style={{ animationDelay: `${index * 90}ms` }} />
      ))}
    </div>
  );
}
