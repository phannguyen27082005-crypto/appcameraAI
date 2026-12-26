export function expectedRoomForCamera(cameraId?: string): string | null {
  const normalized = (cameraId || '').trim().toUpperCase();
  if (normalized === 'CAM') return 'fallguard-cam01';
  const match = /^CAM-(0[1-9]|10)$/.exec(normalized);
  return match ? `fallguard-cam${match[1]}` : null;
}

export function isCameraVideo(
  identity: string,
  name: string,
  kind: string,
  cameraId?: string,
): boolean {
  if (name !== 'fallguard-camera' || kind !== 'video') return false;
  if (identity === 'raspberry-camera-ai') return true;
  const room = expectedRoomForCamera(cameraId);
  if (!room) return false;
  const suffix = room.slice(-2);
  return identity === `raspberry-camera-ai-${suffix}`;
}

export function playbackProgress(frames: number | undefined, previous: number, lastFrameAt: number, now: number) {
  const advanced = Number.isFinite(frames) && (frames || 0) > previous;
  return { advanced, stalled: !advanced && now - lastFrameAt > 15000 };
}
