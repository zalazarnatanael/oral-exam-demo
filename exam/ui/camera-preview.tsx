"use client";

import { useEffect, useRef } from "react";

export function CameraPreview({ stream, label }: { stream: MediaStream; label: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  // Mirrored, as people expect to see themselves.
  return (
    <video
      ref={video}
      aria-label={label}
      autoPlay
      muted
      playsInline
      className="aspect-[4/3] w-full -scale-x-100 rounded-lg bg-black object-cover"
    />
  );
}
