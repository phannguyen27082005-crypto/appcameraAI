const { Buffer } = require('node:buffer');
const { getFirestore } = require('firebase-admin/firestore');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const SHARE_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHARE_CODE_LENGTH = 10;
const SHARE_INVITE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING_SHARE_INVITES = 50;
const CAMERA_ROOMS = Array.from({ length: 10 }, (_, index) => `fallguard-cam${String(index + 1).padStart(2, '0')}`);

function hashSecret(value) {
  return createHash('sha256').update(value).digest('hex');
}

function createShareCode() {
  const bytes = randomBytes(SHARE_CODE_LENGTH);
  return Array.from(bytes, byte => SHARE_CODE_ALPHABET[byte % SHARE_CODE_ALPHABET.length]).join('');
}

class AccessError extends Error { constructor(status, message) { super(message); this.status = status; } }
function transition(record, actor, action, target, email = '') {
  const next = structuredClone(record);
  const owner = next.ownerUid === actor;
  const uid = ['request','accept','decline'].includes(action) ? actor : target;
  if (!uid || uid === next.ownerUid) throw new AccessError(400, 'INVALID_MEMBER');
  if (!['request','accept','decline'].includes(action) && !owner) throw new AccessError(403, 'OWNER_REQUIRED');
  const key = Buffer.from(uid).toString('base64url');
  const previous = next.members[key] || { uid, revision: 0, status: 'none' };
  const allowed = {
    request: ['none','rejected','declined'], invite: ['none','pending','rejected','declined','revoked'],
    approve: ['pending'], reject: ['pending'], revoke: ['active','invited','revoked'],
    accept: ['invited'], decline: ['invited'],
  };
  if (!allowed[action]?.includes(previous.status)) throw new AccessError(409, 'INVALID_ACCESS_STATE');
  if (Object.keys(next.members).length >= 300 && !next.members[key]) throw new AccessError(409, 'CAMERA_MEMBER_LIMIT');
  const status = { request:'pending',invite:'invited',approve:'active',reject:'rejected',revoke:'revoked',accept:'active',decline:'declined' }[action];
  next.members[key] = { uid, email: email || previous.email || '', status, revision: previous.revision + 1, updatedAt: Date.now() };
  next.updatedAt = Date.now();
  return next;
}
function permission(record, uid) {
  if (!record) return null;
  if (record.ownerUid === uid) return { revision: 0, role: 'owner' };
  const member = record.members?.[Buffer.from(uid).toString('base64url')];
  return member?.status === 'active' ? { revision: member.revision, role: 'viewer' } : null;
}
function createAccessService(firebase, roomClient, database) {
  // The default database supports Spark; deployed rules deny all client ACL writes.
  const db = database || getFirestore(firebase);
  const ref = db.doc('cameraAccess/CAM');
  const read = async () => (await ref.get()).data();
  const service = {
    async canView(uid) { return !!permission(await read(), uid); },
    async issueIdentity(uid) {
      return db.runTransaction(async tx => {
        const record = (await tx.get(ref)).data();
        const access = permission(record, uid);
        if (!access) throw new AccessError(403, 'CAMERA_ACCESS_DENIED');
        // A write serializes issuance with revocation across server instances.
        tx.update(ref, { lastIssuedAt: Date.now() });
        return `fg|${Buffer.from(uid).toString('base64url')}|${access.revision}|${randomUUID()}`;
      });
    },
    async status(uid) {
      const record = await read();
      if (!record) throw new AccessError(503, 'CAMERA_NOT_PROVISIONED');
      const own = record.members[Buffer.from(uid).toString('base64url')];
      return { cameraId:'CAM-01', role: record.ownerUid === uid ? 'owner' : 'viewer', status: record.ownerUid === uid ? 'active' : own?.status || 'none', members: record.ownerUid === uid ? Object.values(record.members) : [] };
    },
    async createShareInvite(uid) {
      let token;
      let code;
      let expiresAt;
      await db.runTransaction(async tx => {
        const record = (await tx.get(ref)).data();
        if (!record) throw new AccessError(503, 'CAMERA_NOT_PROVISIONED');
        if (record.ownerUid !== uid) throw new AccessError(403, 'OWNER_REQUIRED');
        const now = Date.now();
        const shareInvites = Object.fromEntries(
          Object.entries(record.shareInvites || {}).filter(([, invite]) =>
            (invite.status === 'pending' && invite.expiresAt > now) ||
            (invite.status === 'claimed' && invite.claimedAt > now - 30 * 24 * 60 * 60 * 1000)
          )
        );
        const pendingCount = Object.values(shareInvites).filter(invite => invite.status === 'pending').length;
        if (pendingCount >= MAX_PENDING_SHARE_INVITES) {
          throw new AccessError(409, 'SHARE_INVITE_LIMIT');
        }
        token = randomBytes(32).toString('base64url');
        code = createShareCode();
        expiresAt = now + SHARE_INVITE_TTL_MS;
        const tokenHash = hashSecret(token);
        shareInvites[tokenHash] = {
          codeHash: hashSecret(code),
          status: 'pending',
          createdAt: now,
          expiresAt,
        };
        tx.update(ref, { shareInvites, updatedAt: now });
      });
      return { cameraId: 'CAM-01', token, code, expiresAt };
    },
    async redeemShareInvite(uid, email, { token, code }) {
      const tokenHash = token ? hashSecret(token) : undefined;
      const codeHash = code ? hashSecret(code) : undefined;
      const now = Date.now();
      return db.runTransaction(async tx => {
        const record = (await tx.get(ref)).data();
        if (!record) throw new AccessError(503, 'CAMERA_NOT_PROVISIONED');
        if (record.ownerUid === uid) throw new AccessError(400, 'OWNER_CANNOT_REDEEM');
        const shareInvites = record.shareInvites || {};
        const inviteHash = tokenHash
          ? tokenHash
          : Object.keys(shareInvites).find(key => shareInvites[key].codeHash === codeHash);
        const invite = inviteHash ? shareInvites[inviteHash] : undefined;
        if (!invite) throw new AccessError(404, 'SHARE_INVITE_NOT_FOUND');
        if (invite.status !== 'pending') throw new AccessError(409, 'SHARE_INVITE_USED');
        if (invite.expiresAt <= now) throw new AccessError(410, 'SHARE_INVITE_EXPIRED');

        const members = record.members || {};
        const memberKey = Buffer.from(uid).toString('base64url');
        const previous = members[memberKey] || { uid, revision: 0 };
        if (!members[memberKey] && Object.keys(members).length >= 300) {
          throw new AccessError(409, 'CAMERA_MEMBER_LIMIT');
        }
        const nextMembers = { ...members };
        if (previous.status !== 'active') {
          nextMembers[memberKey] = {
            uid,
            email: email || previous.email || '',
            status: 'active',
            revision: (previous.revision || 0) + 1,
            updatedAt: now,
          };
        }
        const nextInvites = {
          ...shareInvites,
          [inviteHash]: { ...invite, status: 'claimed', claimedByUid: uid, claimedAt: now },
        };
        tx.update(ref, { members: nextMembers, shareInvites: nextInvites, updatedAt: now });
        return { ok: true, cameraId: 'CAM-01', status: 'active' };
      });
    },
    async change(uid, action, target, email) {
      await db.runTransaction(async tx => {
        const record = (await tx.get(ref)).data();
        if (!record) throw new AccessError(503, 'CAMERA_NOT_PROVISIONED');
        tx.set(ref, transition(record, uid, action, target, email));
      });
      let disconnectPending = false;
      if (action === 'revoke') { try { await service.enforce(); } catch { disconnectPending = true; } }
      return { ok: true, disconnectPending };
    },
    async enforce() {
      let roomNames = ['fallguard-cam01'];
      if (typeof roomClient.listRooms === 'function') {
        const activeRooms = await roomClient.listRooms(CAMERA_ROOMS);
        roomNames = activeRooms
          .filter(room => room && room.name && (room.numParticipants === undefined || room.numParticipants > 0))
          .map(room => room.name);
        if (roomNames.length === 0) return;
      }
      let cachedRecord;
      const getRecord = async () => {
        if (cachedRecord === undefined) cachedRecord = await read();
        return cachedRecord;
      };
      for (const roomName of roomNames) {
        let participants;
        try { participants = await roomClient.listParticipants(roomName); }
        catch (error) { if (error.code === 'not_found' || error.status === 404) continue; throw error; }
        if (!participants.some(participant => participant.identity.startsWith('fg|'))) continue;
        const record = await getRecord();
        await Promise.all(participants.map(async participant => {
          const parts = participant.identity.split('|');
          if (parts[0] !== 'fg') return; // Camera publisher is never managed as a viewer.
          const uid = Buffer.from(parts[1] || '', 'base64url').toString();
          const access = permission(record, uid);
          if (!access || String(access.revision) !== parts[2]) await roomClient.removeParticipant(roomName, participant.identity);
        }));
      }
    },
  };
  return service;
}
module.exports = { createAccessService, transition, permission, AccessError };
