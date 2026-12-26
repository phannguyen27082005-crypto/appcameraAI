const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { TokenVerifier } = require('livekit-server-sdk');
const { createLivekitApp, readConfig } = require('./livekit-app');
const { randomUUID } = require('node:crypto');
const { AccessError } = require('./camera-access');

const env = {
  LIVEKIT_URL: 'wss://camera-ai-fl2ul0x1.livekit.cloud',
  LIVEKIT_API_KEY: 'test-key', LIVEKIT_API_SECRET: randomBytes(32).toString('hex'),
  FIREBASE_PROJECT_ID: 'test-project', CAM01_VIEWER_UIDS: 'allowed-uid',
};

async function fixture(t) {
  const config = readConfig(env);
  const checks = [];
  const access = {
    canView: async uid => uid === 'allowed-uid',
    issueIdentity: async uid => { if (uid !== 'allowed-uid') throw new AccessError(403,'CAMERA_ACCESS_DENIED'); return uid + ':' + randomUUID(); },
    status: async uid => ({ role: uid === 'allowed-uid' ? 'owner' : 'viewer', status: 'none', members: [] }),
    change: async (uid, action, target) => ({ uid, action, target }),
    createShareInvite: async uid => {
      if (uid !== 'allowed-uid') throw new AccessError(403, 'OWNER_REQUIRED');
      return { cameraId: 'CAM-01', code: '23456789AB', token: 'A'.repeat(43), expiresAt: Date.now() + 86400000 };
    },
    redeemShareInvite: async (uid, email, credential) => ({ uid, email, ...credential }),
  };
  const app = createLivekitApp({ config, access, findUserByEmail: async () => ({uid:'invited-uid', email:'test@example.com'}), verifyIdToken: async (token, revoked) => {
    checks.push(revoked);
    if (token === 'valid') return { uid: 'allowed-uid', firebase: { sign_in_provider: 'password' } };
    if (token === 'other') return { uid: 'other-uid' };
    if (token === 'anonymous') return { uid: 'allowed-uid', firebase: { sign_in_provider: 'anonymous' } };
    throw new Error('invalid, expired, revoked, or wrong project');
  } });
  const server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (token, body = { cameraId: 'CAM-01' }) => fetch(`${base}/api/livekit/viewer-token`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { base, request, checks };
}

test('configuration fails closed for missing ACL/secrets or insecure LiveKit URL', () => {
  for (const name of Object.keys(env).filter(name => name !== 'CAM01_VIEWER_UIDS')) assert.throws(() => readConfig({ ...env, [name]: '' }));
  assert.throws(() => readConfig({ ...env, LIVEKIT_URL: 'ws://localhost' }));
  assert.doesNotThrow(() => readConfig({ ...env, CAM01_VIEWER_UIDS: '' }));
});

test('missing, invalid, revoked/expired, and anonymous authentication cannot obtain tokens', async t => {
  const { request, checks } = await fixture(t);
  for (const token of [undefined, 'invalid', 'revoked', 'expired', 'anonymous']) {
    assert.equal((await request(token)).status, 401);
  }
  assert.ok(checks.every(value => value === true));
});

test('signed-in user without camera permission is denied, including forged UID in body', async t => {
  const { request } = await fixture(t);
  const response = await request('other', { cameraId: 'CAM-01', uid: 'allowed-uid' });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).token, undefined);
});

test('unknown camera cannot be used to mint arbitrary room tokens', async t => {
  const { request } = await fixture(t);
  for (const invalid of ['CAM-00', 'CAM-11', 'attacker-room', '']) {
    assert.equal((await request('valid', { cameraId: invalid })).status, 404);
  }
});

test('all ten household cameras CAM-01..CAM-10 mint receive-only tokens scoped to their own room', async t => {
  const { request } = await fixture(t);
  for (let i = 1; i <= 10; i++) {
    const suffix = String(i).padStart(2, '0');
    const cameraId = `CAM-${suffix}`;
    const expectedRoom = `fallguard-cam${suffix}`;
    const response = await request('valid', { cameraId, roomName: 'attacker-room', canPublish: true });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.cameraId, cameraId);
    assert.equal(data.roomName, expectedRoom);
    const claims = await new TokenVerifier(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET).verify(data.token);
    assert.equal(claims.video.room, expectedRoom);
    assert.equal(claims.video.canSubscribe, true);
    assert.equal(claims.video.canPublish, false);
  }
});

test('authorized token has valid signature, fixed room, 120-second lifetime and receive-only grants', async t => {
  const { request } = await fixture(t);
  const response = await request('valid', { cameraId: 'CAM-01', roomName: 'attacker-room', canPublish: true });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = await response.json();
  const claims = await new TokenVerifier(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET).verify(data.token);
  assert.equal(claims.video.room, 'fallguard-cam01');
  assert.equal(claims.video.roomJoin, true);
  assert.equal(claims.video.canSubscribe, true);
  for (const grant of ['canPublish', 'canPublishData', 'roomAdmin', 'roomCreate', 'roomList', 'roomRecord', 'canUpdateOwnMetadata']) {
    assert.equal(claims.video[grant], false);
  }
  assert.ok(claims.exp - Math.floor(Date.now() / 1000) <= 120);
  assert.ok(claims.exp - Math.floor(Date.now() / 1000) >= 115);
  assert.match(claims.sub, /^allowed-uid:/);
  assert.equal(data.serverUrl, env.LIVEKIT_URL);
  assert.ok(!JSON.stringify(data).includes(env.LIVEKIT_API_SECRET));
  const second = await (await request('valid')).json();
  assert.notEqual(data.token, second.token);
});

test('camera discovery is authenticated and only lists granted cameras', async t => {
  const { base } = await fixture(t);
  assert.equal((await fetch(`${base}/api/livekit/cameras`)).status, 401);
  const expectedTen = Array.from({ length: 10 }, (_, i) => `CAM-${String(i + 1).padStart(2, '0')}`);
  for (const [token, expected] of [['valid', expectedTen], ['other', []]]) {
    const response = await fetch(`${base}/api/livekit/cameras`, { headers: { Authorization: `Bearer ${token}` } });
    assert.deepEqual((await response.json()).cameras.map(camera => camera.id), expected);
  }
});

test('CAM and legacy CAM-01 use the same room and permission checks', async t => {
  const { request } = await fixture(t);
  for (const cameraId of ['CAM', 'CAM-01']) {
    const response = await request('valid', { cameraId });
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.cameraId, cameraId);
    const claims = await new TokenVerifier(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET).verify(data.token);
    assert.equal(claims.video.room, 'fallguard-cam01');
    assert.equal(claims.video.canPublish, false);
    assert.equal((await request('other', { cameraId })).status, 403);
  }
});

test('public viewer assets contain no credentials; legacy mock API is not exposed', async t => {
  const { base } = await fixture(t);
  for (const route of ['/viewer', '/viewer.js', '/viewer.css', '/livekit-client.umd.js']) {
    const response = await fetch(`${base}${route}`);
    assert.equal(response.status, 200, route);
    const body = await response.text();
    assert.ok(!body.includes(env.LIVEKIT_API_SECRET));
    if (route === '/viewer') assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
  }
  assert.equal((await fetch(`${base}/api/auth/login`, { method: 'POST' })).status, 404);
});

test('token endpoint limits repeated authorized requests', async t => {
  const { request } = await fixture(t);
  for (let i = 0; i < 20; i++) assert.equal((await request('valid')).status, 200);
  const response = await request('valid');
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '60');
});

test('malformed JSON is rejected without leaking internals', async t => {
  const { base } = await fixture(t);
  const response = await fetch(`${base}/api/livekit/viewer-token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'REQUEST_FAILED' });
});

test('viewer cannot spoof owner UID to invite, approve, reject or revoke', async t => {
  const {base}=await fixture(t);
  for(const action of ['invite','approve','reject','revoke']) {
    const response=await fetch(`${base}/api/livekit/access`,{method:'POST',headers:{Authorization:'Bearer other','Content-Type':'application/json'},body:JSON.stringify({cameraId:'CAM',uid:'allowed-uid',action,targetUid:'allowed-uid',email:'test@example.com'})});
    assert.equal(response.status,403);
  }
});

test('share invites require authentication, owner creation, and a valid one-time credential shape', async t => {
  const { base } = await fixture(t);
  const post = (token, body) => fetch(`${base}/api/livekit/share-invites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const create = { cameraId: 'CAM-01', action: 'create' };
  assert.equal((await post(undefined, create)).status, 401);
  assert.equal((await post('other', create)).status, 403);
  const created = await post('valid', create);
  assert.equal(created.status, 200);
  assert.match((await created.json()).token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal((await post('valid', { ...create, cameraId: 'CAM-11' })).status, 404);

  const redeemed = await post('other', { cameraId: 'CAM', action: 'redeem', code: '2345-6789ab' });
  assert.equal(redeemed.status, 200);
  assert.deepEqual(await redeemed.json(), {
    uid: 'other-uid', email: '', code: '23456789AB', token: '',
  });
  assert.equal((await post('other', { cameraId: 'CAM-01', action: 'redeem', code: 'bad' })).status, 400);
  assert.equal((await post('other', { cameraId: 'CAM-01', action: 'redeem', code: '23456789AB', token: 'A'.repeat(43) })).status, 400);
});

test('share-code redemption is rate limited per signed-in Firebase UID', async t => {
  const { base } = await fixture(t);
  const post = () => fetch(`${base}/api/livekit/share-invites`, {
    method: 'POST',
    headers: { Authorization: 'Bearer other', 'Content-Type': 'application/json' },
    body: JSON.stringify({ cameraId: 'CAM-01', action: 'redeem', code: '23456789AB' }),
  });
  for (let attempt = 0; attempt < 10; attempt++) assert.equal((await post()).status, 200);
  const limited = await post();
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '600');
});
