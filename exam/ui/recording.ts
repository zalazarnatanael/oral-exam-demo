/** Takes a JPEG of what the video shows now. null when it has no picture yet. */
export function takePicture(video: HTMLVideoElement, width: number): string | null {
  if (!video.videoWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((width * video.videoHeight) / video.videoWidth);
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

/** An event that never comes must not block the review. */
function once(video: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 4_000);
    video.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
  });
}

/**
 * Browsers record without writing the length in the file, so the video says it lasts forever and its
 * controls do not work. Jumping to the end makes the browser find the real length.
 */
export async function findLength(video: HTMLVideoElement): Promise<void> {
  if (video.readyState < HTMLMediaElement.HAVE_METADATA) await once(video, "loadedmetadata");
  if (Number.isFinite(video.duration)) return;
  const ready = once(video, "seeked");
  video.currentTime = Number.MAX_SAFE_INTEGER;
  await ready;
  const back = once(video, "seeked");
  video.currentTime = 0;
  await back;
}

export async function openRecording(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  await findLength(video);
  return video;
}

export async function picturesAt(video: HTMLVideoElement, times: number[], width: number): Promise<string[]> {
  const pictures: string[] = [];
  for (const time of times) {
    const ready = once(video, "seeked");
    video.currentTime = time / 1_000;
    await ready;
    const picture = takePicture(video, width);
    if (picture) pictures.push(picture);
  }
  return pictures;
}
