/* global __dirname */
const express = require('express');
const path = require('node:path');
const { AccessToken } = require('livekit-server-sdk');
const { AccessError } = require('./camera-access');

const CAMERAS = Array.from({ length: 10 }, (_, index) => {
  const suffix = String(index + 1).padStart(2, '0');
  return { id: `CAM-${suffix}`, roomName: `fallguard-cam${suffix}` };
});
const CAMERA_BY_ID = new Map(CAMERAS.map(camera => [camera.id, camera]));
CAMERA_BY_ID.set('CAM', CAMERAS[0]);
const TOKEN_TTL_SECONDS = 120;

function resolveCamera(rawCameraId) {
  if (typeof rawCameraId !== 'string') return null;
  return CAMERA_BY_ID.get(rawCameraId.trim().toUpperCase()) || null;
}

function readConfig(env) {
  for (const name of ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET', 'FIREBASE_PROJECT_ID']) {
    if (!env[name]?.trim()) throw new Error(`Missing environment variable: ${name}`);
  }
  const url = new URL(env.LIVEKIT_URL);
  if (url.protocol !== 'wss:' || url.username || url.password || url.search || url.hash) {
    throw new Error('LIVEKIT_URL must be a wss:// server URL');
  }
  return { url: url.origin, apiKey: env.LIVEKIT_API_KEY, apiSecret: env.LIVEKIT_API_SECRET };
}

// Firebase verification is injected for tests; production always uses Admin Auth.
function createLivekitApp({ config, verifyIdToken, access, findUserByEmail }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(express.json({ limit: '4kb' }));
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'fallguard-livekit' }));

  app.get('/viewer', (_req, res) => {
    const httpsOrigin = config.url.replace(/^wss:/, 'https:');
    res.set('Content-Security-Policy', `default-src 'none'; script-src 'self'; style-src 'self'; connect-src ${config.url} ${httpsOrigin} wss://*.livekit.cloud https://*.livekit.cloud; media-src blob:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);
    res.sendFile(path.join(__dirname, 'viewer/index.html'));
  });
  app.get('/viewer.js', (_req, res) => res.sendFile(path.join(__dirname, 'viewer/viewer.js')));
  app.get('/viewer.css', (_req, res) => res.sendFile(path.join(__dirname, 'viewer/viewer.css')));
  app.get('/livekit-client.umd.js', (_req, res) => {
    res.sendFile(path.join(path.dirname(require.resolve('livekit-client')), 'livekit-client.umd.js'));
  });

  app.use('/api/livekit', async (req, res, next) => {
    const match = /^Bearer (\S+)$/i.exec(req.get('authorization') || '');
    if (!match) return res.status(401).json({ error: 'UNAUTHENTICATED' });
    try {
      // checkRevoked=true also rejects disabled users and revoked sessions.
      const decoded = await verifyIdToken(match[1], true);
      if (!decoded.uid || decoded.firebase?.sign_in_provider === 'anonymous') {
        return res.status(401).json({ error: 'UNAUTHENTICATED' });
      }
      req.viewerUid = decoded.uid;
      req.viewerEmail = decoded.email || '';
      next();
    } catch {
      return res.status(401).json({ error: 'UNAUTHENTICATED' });
    }
  });

  app.get('/api/livekit/cameras', async (req, res) => {
    res.json({ cameras: await access.canView(req.viewerUid) ? CAMERAS : [] });
  });

  app.get('/api/livekit/access', async (req, res) => res.json(await access.status(req.viewerUid)));
  app.post('/api/livekit/access', async (req, res) => {
    if (!resolveCamera(req.body?.cameraId)) return res.status(404).json({ error: 'CAMERA_NOT_FOUND' });
    const { action } = req.body;
    if (!['request','invite','approve','reject','revoke','accept','decline'].includes(action)) return res.status(400).json({ error: 'INVALID_ACTION' });
    let target = req.body.targetUid;
    let email = req.viewerEmail;
    if (['invite','approve','reject','revoke'].includes(action)) {
      if ((await access.status(req.viewerUid)).role !== 'owner') return res.status(403).json({ error: 'OWNER_REQUIRED' });
      if (action === 'invite') {
        if (typeof req.body.email !== 'string' || req.body.email.length > 254) return res.status(400).json({ error: 'INVALID_EMAIL' });
        try { const user = await findUserByEmail(req.body.email.trim().toLowerCase()); target = user.uid; email = user.email; }
        catch { return res.status(404).json({ error: 'USER_NOT_FOUND' }); }
      } else email = '';
      if (typeof target !== 'string' || target.length > 128) return res.status(400).json({ error: 'INVALID_MEMBER' });
    }
    res.json(await access.change(req.viewerUid, action, target, email));
  });

  const shareRedemptions = new Map();
  app.post('/api/livekit/share-invites', async (req, res) => {
    if (!resolveCamera(req.body?.cameraId)) return res.status(404).json({ error: 'CAMERA_NOT_FOUND' });
    if (req.body?.action === 'create') {
      return res.json(await access.createShareInvite(req.viewerUid));
    }
    if (req.body?.action !== 'redeem') return res.status(400).json({ error: 'INVALID_ACTION' });

    const code = typeof req.body.code === 'string' ? req.body.code.replace(/[\s-]/g, '').toUpperCase() : '';
    const token = typeof req.body.token === 'string' ? req.body.token : '';
    if (!!code === !!token) return res.status(400).json({ error: 'INVALID_SHARE_CREDENTIAL' });

    const now = Date.now();
    const recent = (shareRedemptions.get(req.viewerUid) || []).filter(time => now - time < 600000);
    if (recent.length >= 10) {
      res.set('Retry-After', '600');
      return res.status(429).json({ error: 'TOO_MANY_REQUESTS' });
    }
    shareRedemptions.set(req.viewerUid, [...recent, now]);

    if (code && !/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/.test(code)) {
      return res.status(400).json({ error: 'INVALID_SHARE_CREDENTIAL' });
    }
    if (token && !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      return res.status(400).json({ error: 'INVALID_SHARE_CREDENTIAL' });
    }
    return res.json(await access.redeemShareInvite(req.viewerUid, req.viewerEmail, { code, token }));
  });

  const issuance = new Map();
  app.post('/api/livekit/viewer-token', async (req, res) => {
    const targetCamera = resolveCamera(req.body?.cameraId);
    if (!targetCamera) return res.status(404).json({ error: 'CAMERA_NOT_FOUND' });
    const identity = await access.issueIdentity(req.viewerUid);
    const now = Date.now();
    const recent = (issuance.get(req.viewerUid) || []).filter(time => now - time < 60000);
    if (recent.length >= 20) {
      res.set('Retry-After', '60');
      return res.status(429).json({ error: 'TOO_MANY_REQUESTS' });
    }
    issuance.set(req.viewerUid, [...recent, now]);
    try {
      const token = new AccessToken(config.apiKey, config.apiSecret, {
        identity,
        ttl: TOKEN_TTL_SECONDS,
      });
      token.addGrant({
        roomJoin: true, room: targetCamera.roomName, canSubscribe: true,
        canPublish: false, canPublishData: false, canUpdateOwnMetadata: false,
        roomAdmin: false, roomCreate: false, roomList: false, roomRecord: false,
      });
      res.json({ token: await token.toJwt(), serverUrl: config.url, cameraId: req.body.cameraId,
        roomName: targetCamera.roomName, expiresAt: Math.floor(now / 1000) + TOKEN_TTL_SECONDS });
    } catch {
      res.status(503).json({ error: 'TOKEN_SERVICE_UNAVAILABLE' });
    }
  });
  app.use((error, _req, res, _next) => {
    const status = [400,403,404,409,410,413,503].includes(error.status) ? error.status : 503;
    res.status(status).json({ error: error instanceof AccessError ? error.message : status === 503 ? 'ACCESS_SERVICE_UNAVAILABLE' : 'REQUEST_FAILED' });
  });
  return app;
}

module.exports = { createLivekitApp, readConfig };
