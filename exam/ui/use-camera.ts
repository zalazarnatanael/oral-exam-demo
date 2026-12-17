"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  /** True when the camera was refused, missing or disconnected. It stays true for the review. */
  const [unavailable, setUnavailable] = useState(false);
  const current = useRef<MediaStream | null>(null);
  const openId = useRef(0);

  const close = useCallback(() => {
    openId.current += 1;
    current.current?.getTracks().forEach((track) => track.stop());
    current.current = null;
    setStream(null);
  }, []);

  useEffect(() => close, [close]);

  /** False only when somebody closed it while the browser was asking for permission. */
  const open = useCallback(async (): Promise<boolean> => {
    close();
    const id = openId.current;
    setUnavailable(false);
    const media = await navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" } })
      .catch(() => null);
    if (id !== openId.current) {
      media?.getTracks().forEach((track) => track.stop());
      return false;
    }
    if (!media) {
      setUnavailable(true);
      return true;
    }
    media.getVideoTracks()[0].addEventListener("ended", () => {
      if (id !== openId.current) return;
      close();
      setUnavailable(true);
    });
    current.current = media;
    setStream(media);
    return true;
  }, [close]);

  return { stream, unavailable, open, close };
}
