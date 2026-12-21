const { initializeApp, applicationDefault, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { createLivekitApp, readConfig } = require('./livekit-app');
const { createAccessService } = require('./camera-access');
const { startFallAlertFcmWorker } = require('./fcm-alerter');
const { RoomServiceClient } = require('livekit-server-sdk');

const config = readConfig(process.env);
if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('The viewer token server must verify production Firebase tokens, not emulator tokens.');
}
function loadFirebaseCredential() {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!inlineJson) return applicationDefault();
  let parsed;
  try { parsed = JSON.parse(inlineJson); }
  catch { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON.'); }
  return cert(parsed);
}
const DEFAULT_DATABASE_URL =
  'https://fall-detection-iot-1be15-default-rtdb.asia-southeast1.firebasedatabase.app';
const firebase = initializeApp({
  credential: loadFirebaseCredential(),
  projectId: process.env.FIREBASE_PROJECT_ID,
  databaseURL: process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL,
});
startFallAlertFcmWorker(firebase);
const rooms = new RoomServiceClient(config.url.replace('wss:', 'https:'), config.apiKey, config.apiSecret);
const access = createAccessService(firebase, rooms);
const app = createLivekitApp({ config, access,
  findUserByEmail: email => getAuth(firebase).getUserByEmail(email),
  verifyIdToken: (token, checkRevoked) => getAuth(firebase).verifyIdToken(token, checkRevoked) });
let enforcing = false;
setInterval(async () => {
  if (enforcing) return;
  enforcing = true;
  try { await access.enforce(); } catch { console.warn('Camera access: session disconnect retry pending'); }
  finally { enforcing = false; }
}, 5000).unref();
const port = Number(process.env.PORT || 5001);
const server = app.listen(port, '0.0.0.0', () => console.log(`FallGuard LiveKit API listening on port ${port}`));
server.requestTimeout = 15000;
server.headersTimeout = 10000;
