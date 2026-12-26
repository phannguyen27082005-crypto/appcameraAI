const test = require('node:test');
const assert = require('node:assert/strict');
const { expectedRoomForCamera, isCameraVideo, playbackProgress } = require('../src/utils/cameraPlayback.ts');

test('only the configured publisher video is eligible for subscription', () => {
  assert.equal(isCameraVideo('raspberry-camera-ai', 'fallguard-camera', 'video'), true);
  assert.equal(isCameraVideo('raspberry-camera-ai-02', 'fallguard-camera', 'video', 'CAM-02'), true);
  assert.equal(isCameraVideo('raspberry-camera-ai-03', 'fallguard-camera', 'video', 'CAM-02'), false);
  assert.equal(isCameraVideo('another-publisher', 'fallguard-camera', 'video'), false);
  assert.equal(isCameraVideo('raspberry-camera-ai', 'another-track', 'video'), false);
  assert.equal(isCameraVideo('raspberry-camera-ai', 'fallguard-camera', 'audio'), false);
});

test('maps CAM and CAM-01..CAM-10 to isolated LiveKit rooms and rejects invalid IDs', () => {
  assert.equal(expectedRoomForCamera('CAM'), 'fallguard-cam01');
  assert.equal(expectedRoomForCamera('CAM-01'), 'fallguard-cam01');
  assert.equal(expectedRoomForCamera('cam-05'), 'fallguard-cam05');
  assert.equal(expectedRoomForCamera('CAM-10'), 'fallguard-cam10');
  assert.equal(expectedRoomForCamera('CAM-00'), null);
  assert.equal(expectedRoomForCamera('CAM-11'), null);
  assert.equal(expectedRoomForCamera('bad'), null);
});

test('joining a room without decoded frames cannot imply online video', () => {
  assert.equal(playbackProgress(undefined, 0, 0, 1000).advanced, false);
  assert.equal(playbackProgress(0, 0, 0, 16000).stalled, true);
  assert.equal(playbackProgress(8, 0, 0, 16000).advanced, true);
  assert.equal(playbackProgress(8, 8, 16000, 32000).stalled, true);
  assert.equal(playbackProgress(9, 8, 16000, 33000).advanced, true);
});
