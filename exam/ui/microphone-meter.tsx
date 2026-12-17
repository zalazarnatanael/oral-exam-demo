"use client";

import { useRef } from "react";
import { useAnalyser } from "./use-analyser";

/** Moves with the real microphone signal, so the student can see that their voice is coming in. */
export function MicrophoneMeter({ stream }: { stream: MediaStream }) {
  const fill = useRef<HTMLSpanElement>(null);

  useAnalyser(stream, (analyser) => {
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    const volume = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
    // Normal speech is around 0.05 to 0.2. The square root makes a quiet voice visible too.
    const level = Math.min(1, Math.sqrt(volume) * 2);
    if (fill.current) fill.current.style.transform = `scaleX(${level})`;
  });

  return (
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-white/20">
      <span ref={fill} className="microphone-level block h-full origin-left rounded-full" />
    </span>
  );
}
