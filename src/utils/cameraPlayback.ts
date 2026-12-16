export function isCameraVideo(identity: string, name: string, kind: string): boolean {
  return identity === 'raspberry-camera-ai' && name === 'fallguard-camera' && kind === 'video';
}

export function playbackProgress(frames: number | undefined, previous: number, lastFrameAt: number, now: number) {
  const advanced = Number.isFinite(frames) && (frames || 0) > previous;
  return { advanced, stalled: !advanced && now - lastFrameAt > 15000 };
}
