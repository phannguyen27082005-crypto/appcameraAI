const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function setup() {
  const data = new Map();
  let failWrite = false;
  const storage = {
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => {
      if (failWrite) { failWrite = false; throw new Error('Disk full'); }
      await new Promise(resolve => setTimeout(resolve, 5));
      data.set(key, value);
    },
  };
  const source = ts.transpileModule(fs.readFileSync('src/services/activityStorage.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const context = { exports: {}, require: name => {
    assert.equal(name, '@react-native-async-storage/async-storage');
    return storage;
  } };
  vm.runInNewContext(source, context);
  return { service: context.exports.activityStorage, data, failNext: () => { failWrite = true; } };
}

test('activity is isolated by account and reads wait for queued writes', async () => {
  const { service } = setup();
  const event = { id: 'event-a', rawDate: '2026-12-11T00:00:00Z' };
  const first = service.save('alice', { events: [event], notifications: [] });
  const second = service.save('alice', { events: [{ ...event, status: 'confirmed_safe' }], notifications: [] });
  const saved = await service.load('alice');
  await Promise.all([first, second]);
  assert.equal(saved.events[0].status, 'confirmed_safe');
  assert.equal((await service.load('bob')).events.length, 0);
});

test('corrupt data does not break login; failed writes do not poison future saves', async () => {
  const { service, data, failNext } = setup();
  data.set('fallguard_activity_v1_alice', '{broken');
  assert.equal((await service.load('alice')).events.length, 0);
  failNext();
  await assert.rejects(service.save('alice', { events: [], notifications: [] }), /Disk full/);
  await service.save('alice', { events: [], notifications: [{ id: 'notification' }] });
  assert.equal((await service.load('alice')).notifications[0].id, 'notification');
});

test('retains at most 500 recent events and filters invalid entries', async () => {
  const { service, data } = setup();
  await service.save('alice', { events: Array.from({ length: 700 }, (_, i) => ({ id: String(i), rawDate: '2026-12-11' })), notifications: [] });
  assert.equal((await service.load('alice')).events.length, 500);
  data.set('fallguard_activity_v1_bob', JSON.stringify({ events: [null, {}, { id: 'valid', rawDate: '2026-12-11' }], notifications: [null] }));
  assert.equal((await service.load('bob')).events.length, 1);
  assert.equal((await service.load('bob')).notifications.length, 0);
});
