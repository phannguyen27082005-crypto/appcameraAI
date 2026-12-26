const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function setup(fetch, origin = 'https://api.example.com') {
  const auth = { currentUser: { uid: 'owner', getIdToken: async () => 'firebase-test-token' } };
  const storage = new Map();
  const output = ts.transpileModule(fs.readFileSync('src/services/livekitService.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const context = { exports: {}, URL, fetch, process: { env: { EXPO_PUBLIC_LIVEKIT_API_URL: origin } }, require: name => name === '../config/firebase' ? { auth } : {
    getItem: async key => storage.get(key) ?? null,
    setItem: async (key, value) => storage.set(key, value),
  } };
  vm.runInNewContext(output, context);
  return { service: context.exports, auth, storage };
}

test('DNS failure produces an actionable message without leaking native errors', async () => {
  const { service } = setup(async () => { throw new Error('java.net.UnknownHostException: stale.trycloudflare.com'); });
  await assert.rejects(service.livekitRequest('viewer-token', 'owner', new AbortController().signal, 'CAM-01'), error => {
    assert.match(error.message, /Không liên lạc được/);
    assert.doesNotMatch(error.message, /UnknownHostException|stale.trycloudflare/);
    return true;
  });
});

test('cancelled network request remains a cancellation rather than a server failure', async () => {
  const controller = new AbortController();
  const { service } = setup(async () => { controller.abort(); throw new Error('aborted'); });
  await assert.rejects(service.livekitRequest('access', 'owner', controller.signal), /bị hủy hoặc quá hạn/);
});

test('HTML from a tunnel is distinguished from a successful API response', async () => {
  const { service } = setup(async () => new Response('<html>tunnel error</html>', { status: 200 }));
  await assert.rejects(service.livekitRequest('access', 'owner', new AbortController().signal), /dữ liệu không hợp lệ/);
});

test('401 refreshes Firebase token and preserves camera scope', async () => {
  const calls = [], refreshes = [];
  const { service, auth } = setup(async (url, options) => {
    calls.push({ url, options });
    return calls.length === 1 ? new Response('', { status: 401 }) : Response.json({ token: 'viewer-token' });
  });
  auth.currentUser.getIdToken = async refresh => { refreshes.push(refresh); return refresh ? 'fresh' : 'old'; };
  const result = await service.livekitRequest('viewer-token', 'owner', new AbortController().signal, 'CAM-01');
  assert.equal(result.token, 'viewer-token');
  assert.deepEqual(refreshes, [false, true]);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer fresh');
  assert.equal(JSON.parse(calls[1].options.body).cameraId, 'CAM-01');
});

test('missing configuration is actionable and non-HTTPS origins stay rejected', () => {
  assert.throws(() => setup(null, '').service.requireLivekitOrigin(), /Chưa cấu hình/);
  assert.throws(() => setup(null, 'http://example.com').service.requireLivekitOrigin(), /HTTPS/);
});

test('saving a new server probes without credentials and subsequent requests use the saved origin', async () => {
  const calls = [];
  const { service } = setup(async (url, options) => {
    calls.push({ url, options });
    return Response.json(url.endsWith('/health') ? { status: 'ok', service: 'fallguard-livekit' } : { status: 'active' });
  });
  const signal = new AbortController().signal;
  await service.saveLivekitOrigin(' https://new.example.com/ ', signal);
  assert.equal(calls[0].options.headers, undefined);
  assert.equal(calls[0].options.redirect, 'error');
  await service.livekitRequest('access', 'owner', signal);
  assert.equal(calls[1].url, 'https://new.example.com/api/livekit/access');
});

test('invalid or unreachable endpoints cannot replace the working configuration', async () => {
  const { service, storage } = setup(async () => Response.json({ status: 'ok', service: 'unrelated-app' }));
  await assert.rejects(service.saveLivekitOrigin('https://wrong.example.com', new AbortController().signal), /không phải máy chủ/);
  assert.equal(storage.size, 0);
  assert.equal(await service.getLivekitOrigin(), 'https://api.example.com');
  for (const value of ['http://example.com', 'https://example.com/path', 'https://user:pass@example.com', 'https://example.com?token=secret']) {
    assert.throws(() => service.requireLivekitOrigin(value), /HTTPS/);
  }
});
