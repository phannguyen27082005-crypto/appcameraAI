const test = require('node:test');
const assert = require('node:assert/strict');
const { isCameraVideo, playbackProgress } = require('../src/utils/cameraPlayback.ts');
test('only the configured publisher video is eligible for subscription', () => {
  assert.equal(isCameraVideo('raspberry-camera-ai', 'fallguard-camera', 'video'), true);
  assert.equal(isCameraVideo('another-publisher', 'fallguard-camera', 'video'), false);
  assert.equal(isCameraVideo('raspberry-camera-ai', 'another-track', 'video'), false);
  assert.equal(isCameraVideo('raspberry-camera-ai', 'fallguard-camera', 'audio'), false);
});
test('joining a room without decoded frames cannot imply online video', () => {
  assert.equal(playbackProgress(undefined, 0, 0, 1000).advanced, false);
  assert.equal(playbackProgress(0, 0, 0, 16000).stalled, true);
  assert.equal(playbackProgress(8, 0, 0, 16000).advanced, true);
  assert.equal(playbackProgress(8, 8, 16000, 32000).stalled, true);
  assert.equal(playbackProgress(9, 8, 16000, 33000).advanced, true);
});
