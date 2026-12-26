const { test } = require('node:test');
const assert = require('node:assert/strict');
const { transition, permission, createAccessService } = require('./camera-access');
const { Buffer } = require('node:buffer');
const { createHash } = require('node:crypto');
const fresh = () => ({ownerUid:'owner',members:{}});
test('new users denied; request cannot grant access; only owner can approve', () => {
  let record = fresh();
  assert.equal(permission(record,'new'),null);
  record = transition(record,'new','request','owner','new@example.com');
  assert.equal(permission(record,'new'),null);
  assert.throws(() => transition(record,'new','approve','new'), {status:403});
  record = transition(record,'owner','approve','new');
  assert.equal(permission(record,'new').role,'viewer');
});
test('invitation only grants access on acceptance by intended user', () => {
  let record = transition(fresh(),'owner','invite','guest');
  assert.equal(permission(record,'guest'),null);
  assert.throws(() => transition(record,'attacker','accept','guest'),{status:409});
  record = transition(record,'guest','accept','attacker');
  assert.equal(permission(record,'guest').role,'viewer');
  assert.equal(permission(record,'attacker'),null);
});
test('revoke removes permission and re-invite cannot revive old session revision', () => {
  let record = transition(fresh(),'owner','invite','guest');
  record = transition(record,'guest','accept');
  const old = permission(record,'guest').revision;
  record = transition(record,'owner','revoke','guest');
  assert.equal(permission(record,'guest'),null);
  assert.throws(() => transition(record,'guest','request'),{status:409});
  record = transition(record,'owner','invite','guest');
  record = transition(record,'guest','accept');
  assert.notEqual(permission(record,'guest').revision,old);
});
test('owner cannot be revoked and viewer cannot manage another viewer', () => {
  assert.throws(() => transition(fresh(),'owner','revoke','owner'),{status:400});
  for(const action of ['approve','reject','invite','revoke']) assert.throws(() => transition(fresh(),'guest',action,'other'),{status:403});
});
test('reject and decline never grant viewing; transitions reject stale approvals', () => {
  let record = transition(fresh(),'guest','request');
  record = transition(record,'owner','reject','guest');
  assert.equal(permission(record,'guest'),null);
  assert.throws(() => transition(record,'owner','approve','guest'),{status:409});
  record = transition(record,'owner','invite','guest');
  record = transition(record,'guest','decline');
  assert.equal(permission(record,'guest'),null);
});

test('enforcement disconnects revoked and old revision viewers but never camera publisher', async () => {
  let record = transition(fresh(),'owner','invite','guest');
  record = transition(record,'guest','accept');
  const revision = permission(record,'guest').revision;
  const encoded = Buffer.from('guest').toString('base64url');
  const active = `fg|${encoded}|${revision}|one`;
  const stale = `fg|${encoded}|${revision-1}|two`;
  const removed = [];
  const rooms = {listParticipants:async()=>[{identity:active},{identity:stale},{identity:'raspberry-publisher'}],removeParticipant:async(room,id)=>removed.push(id)};
  const database = {doc:()=>({get:async()=>({data:()=>record})})};
  const service = createAccessService(null,rooms,database);
  await service.enforce();
  assert.deepEqual(removed,[stale]);
  record = transition(record,'owner','revoke','guest');
  removed.length=0;
  await service.enforce();
  assert.deepEqual(removed,[active,stale]);
});

test('share codes are stored as hashes, grant access once, and can be revoked normally', async () => {
  let record = fresh();
  const ref = {};
  const db = {
    doc: () => ref,
    runTransaction: async callback => callback({
      get: async () => ({ data: () => structuredClone(record) }),
      update: (_ref, patch) => { record = { ...record, ...structuredClone(patch) }; },
    }),
  };
  const service = createAccessService(null, {}, db);
  const invite = await service.createShareInvite('owner');
  assert.match(invite.code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
  assert.match(invite.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(record.shareInvites[createHash('sha256').update(invite.token).digest('hex')].codeHash,
    createHash('sha256').update(invite.code).digest('hex'));
  assert.ok(!JSON.stringify(record).includes(invite.code));
  assert.ok(!JSON.stringify(record).includes(invite.token));
  await assert.rejects(service.createShareInvite('guest'), { status: 403 });

  const result = await service.redeemShareInvite('guest', 'guest@example.com', { code: invite.code });
  assert.deepEqual(result, { ok: true, cameraId: 'CAM-01', status: 'active' });
  assert.equal(permission(record, 'guest').role, 'viewer');
  assert.equal(record.members[Buffer.from('guest').toString('base64url')].email, 'guest@example.com');
  await assert.rejects(service.redeemShareInvite('other', '', { token: invite.token }), { status: 409 });

  record = transition(record, 'owner', 'revoke', 'guest');
  assert.equal(permission(record, 'guest'), null);
});

test('expired share invites cannot grant access', async () => {
  let record = fresh();
  const ref = {};
  const db = {
    doc: () => ref,
    runTransaction: async callback => callback({
      get: async () => ({ data: () => structuredClone(record) }),
      update: (_ref, patch) => { record = { ...record, ...structuredClone(patch) }; },
    }),
  };
  const service = createAccessService(null, {}, db);
  const invite = await service.createShareInvite('owner');
  const inviteHash = createHash('sha256').update(invite.token).digest('hex');
  record.shareInvites[inviteHash].expiresAt = Date.now() - 1;
  await assert.rejects(service.redeemShareInvite('guest', '', { token: invite.token }), { status: 410 });
  assert.equal(permission(record, 'guest'), null);
});

test('share links grant the first recipient and do not reset an existing active session', async () => {
  let record = fresh();
  const ref = {};
  const db = {
    doc: () => ref,
    runTransaction: async callback => callback({
      get: async () => ({ data: () => structuredClone(record) }),
      update: (_ref, patch) => { record = { ...record, ...structuredClone(patch) }; },
    }),
  };
  const service = createAccessService(null, {}, db);
  const firstInvite = await service.createShareInvite('owner');
  await service.redeemShareInvite('guest', '', { token: firstInvite.token });
  const revision = permission(record, 'guest').revision;
  assert.equal(permission(record, 'other'), null);

  const secondInvite = await service.createShareInvite('owner');
  await service.redeemShareInvite('guest', '', { token: secondInvite.token });
  assert.equal(permission(record, 'guest').revision, revision);
  await assert.rejects(
    service.redeemShareInvite('other', '', { token: secondInvite.token }),
    { status: 409 },
  );
});

test('enforce scans active rooms across CAM-01..CAM-10 and builds alarm FCM payload', async () => {
  const { buildFallFcmMessage, FALL_ALERT_CHANNEL_ID } = require('./fcm-alerter');
  let record = transition(fresh(), 'owner', 'invite', 'guest');
  record = transition(record, 'guest', 'accept');
  const revision = permission(record, 'guest').revision;
  const encoded = Buffer.from('guest').toString('base64url');
  const staleCam02 = `fg|${encoded}|${revision - 1}|cam2`;
  const removed = [];
  let dbReads = 0;
  const rooms = {
    listRooms: async () => [{ name: 'fallguard-cam02', numParticipants: 2 }, { name: 'fallguard-cam03', numParticipants: 0 }],
    listParticipants: async (room) => room === 'fallguard-cam02' ? [{ identity: staleCam02 }, { identity: 'raspberry-camera-ai' }] : [],
    removeParticipant: async (room, id) => removed.push({ room, id }),
  };
  const database = { doc: () => ({ get: async () => { dbReads++; return { data: () => record }; } }) };
  const service = createAccessService(null, rooms, database);
  await service.enforce();
  assert.deepEqual(removed, [{ room: 'fallguard-cam02', id: staleCam02 }]);
  assert.equal(dbReads, 1);

  const msg = buildFallFcmMessage('alert_99', { camera_id: 'camera_03', confidence: 0.95 }, ['tok-1']);
  assert.equal(FALL_ALERT_CHANNEL_ID, 'fall-alerts-alarm-v1');
  assert.equal(msg.data.cameraId, 'CAM-03');
  assert.equal(msg.android.notification.channelId, 'fall-alerts-alarm-v1');
  assert.equal(msg.android.notification.sound, 'fall_alarm');
  assert.equal(msg.android.notification.defaultSound, false);
  assert.equal(msg.android.notification.defaultVibrateTimings, false);
  assert.ok(Array.isArray(msg.android.notification.vibrateTimingsMillis));
  assert.equal(msg.android.notification.tag, 'fall_alert_99');

  const { collectAuthorizedTokens } = require('./fcm-alerter');
  const fakeDb = {
    doc: (path) => ({
      get: async () => path === 'cameraAccess/CAM'
        ? {
            exists: true,
            data: () => ({
              ownerUid: 'owner-uid',
              members: {
                [Buffer.from('viewer-uid').toString('base64url')]: { uid: 'viewer-uid', status: 'active' },
                [Buffer.from('revoked-uid').toString('base64url')]: { uid: 'revoked-uid', status: 'revoked' },
              },
            }),
          }
        : { exists: false },
    }),
    collection: (path) => ({
      get: async () => {
        if (path === 'users/owner-uid/pushTokens') return { docs: [{ data: () => ({ token: 'tok-owner' }), ref: {} }] };
        if (path === 'users/viewer-uid/pushTokens') return { docs: [{ data: () => ({ token: 'tok-viewer' }), ref: {} }] };
        return { docs: [] };
      },
    }),
  };
  const entries = await collectAuthorizedTokens(fakeDb);
  assert.deepEqual(entries.map(e => e.token), ['tok-owner', 'tok-viewer']);
});
