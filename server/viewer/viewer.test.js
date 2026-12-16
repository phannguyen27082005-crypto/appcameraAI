/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function viewer(supported = true) {
  const messages = [];
  const listeners = {};
  const videoEvents = {};
  const elements = {
    video: { addEventListener: (name, handler) => { videoEvents[name] = handler; }, play: async () => {}, srcObject: null },
    status: {}, play: {},
  };
  const rooms = [];
  const timers = new Map();
  let timerId = 0;
  class Room {
    constructor() { this.handlers = {}; rooms.push(this); }
    on(name, fn) { this.handlers[name] = fn; }
    async connect(url, token, options) { this.connection = { url, token, options }; }
    async disconnect() { this.closed = true; }
  }
  const sdk = { Room, RoomEvent: { TrackSubscribed: 'track', TrackUnsubscribed: 'untrack', Reconnecting: 'reconnecting', Reconnected: 'reconnected', Disconnected: 'disconnected' }, Track: { Kind: { Video: 'video' } } };
  const window = {
    LivekitClient: sdk,
    RTCPeerConnection: supported ? function () {} : undefined,
    ReactNativeWebView: { postMessage: message => messages.push(JSON.parse(message)) },
    addEventListener: (name, fn) => { listeners[name] = fn; },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'viewer.js'), 'utf8'), {
    window, LivekitClient: sdk, document: { getElementById: id => elements[id] },
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; },
    clearTimeout: id => timers.delete(id),
  });
  return { window, messages, elements, videoEvents, rooms, listeners, timers };
}

test('viewer waits for actual video playback, attaches only video, and releases on exit', async () => {
  const v = viewer();
  assert.equal(v.messages[0].type, 'ready');
  await v.window.fallguardConnect({ serverUrl: 'wss://example.test', token: 'viewer-test-token' });
  assert.equal(v.messages.at(-1).state, 'connecting');
  assert.match(v.elements.status.textContent, /chờ camera/);
  const room = v.rooms[0];
  assert.equal(room.connection.options.autoSubscribe, true);
  let attached = 0;
  let detached = 0;
  const track = { kind: 'video', attach: () => { attached++; }, detach: () => { detached++; } };
  room.handlers.track({ ...track, kind: 'audio' });
  assert.equal(attached, 0);
  room.handlers.track(track);
  assert.equal(attached, 1);
  assert.equal(v.messages.at(-1).state, 'connecting');
  v.videoEvents.playing();
  assert.equal(v.messages.at(-1).state, 'connected');
  room.handlers.untrack(track);
  assert.equal(detached, 1);
  assert.equal(v.messages.at(-1).state, 'connecting');
  v.listeners.pagehide();
  assert.equal(room.closed, true);
});

test('unsupported WebRTC shows fallback and does not connect', async () => {
  const v = viewer(false);
  await v.window.fallguardConnect({ serverUrl: 'wss://example.test', token: 'viewer-test-token' });
  assert.equal(v.rooms.length, 0);
  assert.equal(v.messages.at(-1).state, 'disconnected');
  assert.match(v.elements.status.textContent, /Development Build/);
});

test('no video after timeout shows actionable error and late playback can recover', async () => {
  const v = viewer();
  await v.window.fallguardConnect({ serverUrl: 'wss://example.test', token: 'test' });
  for (const timeout of v.timers.values()) timeout();
  assert.equal(v.messages.at(-1).state, 'disconnected');
  assert.match(v.elements.status.textContent, /15 giây/);
  v.videoEvents.playing();
  assert.equal(v.messages.at(-1).state, 'connected');
  assert.equal(v.timers.size, 0);
});

test('new viewer token disconnects the preceding room', async () => {
  const v = viewer();
  await v.window.fallguardConnect({ serverUrl: 'wss://example.test', token: 'first' });
  await v.window.fallguardConnect({ serverUrl: 'wss://example.test', token: 'second' });
  assert.equal(v.rooms[0].closed, true);
  assert.equal(v.rooms[1].connection.token, 'second');
  v.rooms[1].handlers.disconnected();
  assert.equal(v.messages.at(-1).state, 'disconnected');
});
