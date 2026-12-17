"use client";

import { useEffect, useEffectEvent } from "react";

/** Calls `onFrame` on every animation frame with an analyser connected to the stream. */
export function useAnalyser(stream: MediaStream | null, onFrame: (analyser: AnalyserNode) => void) {
  const draw = useEffectEvent(onFrame);

  useEffect(() => {
    if (!stream) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    // Room noise stays below this range, so the bars rest when nobody speaks.
    analyser.minDecibels = -75;
    analyser.maxDecibels = -25;
    context.createMediaStreamSource(stream).connect(analyser);
    let frame = 0;
    const loop = () => {
      draw(analyser);
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
    };
  }, [stream]);
}
