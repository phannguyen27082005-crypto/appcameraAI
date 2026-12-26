const { getDatabase } = require('firebase-admin/database');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

const FALL_ALERT_CHANNEL_ID = 'fall-alerts-alarm-v1';
const FALL_ALERT_SOUND = 'fall_alarm';
const FALL_ALERT_VIBRATION_MS = [0, 450, 150, 450, 150, 700, 150, 450, 150, 700];
const CAMERA_ACCESS_DOC = 'cameraAccess/CAM';
const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

function normalizeCameraId(raw) {
  const value = String(raw || '').trim().toUpperCase();
  if (!value || value === 'CAM') return 'CAM-01';
  const match = /^(?:CAMERA|CAM)[_-]?0?([1-9]|10)$/.exec(value);
  return match ? `CAM-${match[1].padStart(2, '0')}` : value;
}

function normalizeTimestampMs(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return Date.now();
  return value < 1e12 ? value * 1000 : value;
}

async function collectAuthorizedTokens(db) {
  const uids = new Set();
  const accessSnap = await db.doc(CAMERA_ACCESS_DOC).get();
  if (accessSnap.exists) {
    const data = accessSnap.data() || {};
    if (typeof data.ownerUid === 'string' && data.ownerUid.trim()) {
      uids.add(data.ownerUid.trim());
    }
    const members = data.members && typeof data.members === 'object' ? data.members : {};
    for (const [key, member] of Object.entries(members)) {
      if (member && member.status === 'active') {
        const memberUid = typeof member.uid === 'string' && member.uid.trim() ? member.uid.trim() : key;
        uids.add(memberUid);
      }
    }
  }

  const entries = [];
  const seenTokens = new Set();
  for (const uid of uids) {
    const tokenSnap = await db.collection(`users/${uid}/pushTokens`).get();
    for (const doc of tokenSnap.docs) {
      const token = doc.data()?.token;
      if (typeof token === 'string' && token.trim() && !seenTokens.has(token.trim())) {
        seenTokens.add(token.trim());
        entries.push({ token: token.trim(), ref: doc.ref });
      }
    }
  }
  return entries;
}

function buildFallFcmMessage(alertKey, alert, tokens) {
  const cameraId = normalizeCameraId(alert.camera_id || alert.cameraId || 'CAM-01');
  const confidence = typeof alert.confidence === 'number'
    ? ` (${Math.round(Math.max(0, Math.min(1, alert.confidence)) * 100)}%)`
    : '';
  const body = alert.message || `Camera ${cameraId} phát hiện té ngã${confidence}. Kiểm tra ngay!`;

  return {
    tokens,
    notification: {
      title: '🚨 CẢNH BÁO TÉ NGÃ KHẨN CẤP!',
      body,
    },
    data: {
      alertId: String(alertKey || ''),
      eventId: String(alertKey || ''),
      cameraId,
      type: 'fall_alert',
    },
    android: {
      priority: 'high',
      ttl: 120 * 1000,
      notification: {
        channelId: FALL_ALERT_CHANNEL_ID,
        sound: FALL_ALERT_SOUND,
        tag: alertKey ? `fall_${String(alertKey)}` : undefined,
        color: '#D34032',
        visibility: 'public',
        priority: 'max',
        defaultSound: false,
        defaultVibrateTimings: false,
        vibrateTimingsMillis: FALL_ALERT_VIBRATION_MS,
      },
    },
    apns: {
      headers: {
        'apns-priority': '10',
      },
      payload: {
        aps: {
          sound: `${FALL_ALERT_SOUND}.wav`,
          'content-available': 1,
          'interruption-level': 'time-sensitive',
        },
      },
    },
  };
}

function startFallAlertFcmWorker(firebase) {
  const rtdb = getDatabase(firebase);
  const db = getFirestore(firebase);
  const messaging = getMessaging(firebase);
  const startedAt = Date.now();
  const seenKeys = new Set();

  const ref = rtdb.ref('alerts').limitToLast(20);
  const onChildAdded = async (snapshot) => {
    const key = snapshot.key;
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);

    const alert = snapshot.val();
    if (!alert || typeof alert !== 'object' || alert.acknowledged) return;

    const eventTimeMs = normalizeTimestampMs(alert.timestamp);
    // Skip historical backlog on server boot; allow a 2-minute clock skew window.
    if (eventTimeMs < startedAt - 120_000) return;

    try {
      const entries = await collectAuthorizedTokens(db);
      if (entries.length === 0) {
        console.warn(`[FCM] Alert ${key}: chưa có device push token nào được đăng ký.`);
        return;
      }

      const message = buildFallFcmMessage(
        key,
        alert,
        entries.map((entry) => entry.token)
      );
      const response = await messaging.sendEachForMulticast(message);
      console.log(
        `[FCM] Alert ${key}: đã gửi ${response.successCount}/${entries.length} thiết bị.`
      );

      const cleanup = [];
      const failureCounts = new Map();
      response.responses.forEach((result, index) => {
        if (!result.success) {
          const code = result.error?.code || 'unknown';
          failureCounts.set(code, (failureCounts.get(code) || 0) + 1);
          if (INVALID_TOKEN_CODES.has(code)) {
            cleanup.push(entries[index].ref.delete().catch(() => {}));
          }
        }
      });
      if (failureCounts.size > 0) {
        console.warn(`[FCM] Alert ${key}: lỗi gửi theo mã Firebase: ${JSON.stringify(Object.fromEntries(failureCounts))}`);
      }
      if (cleanup.length > 0) await Promise.all(cleanup);
    } catch (error) {
      console.warn(`[FCM] Lỗi gửi push alert ${key}:`, error instanceof Error ? error.message : error);
    }
  };

  ref.on('child_added', (snapshot) => {
    void onChildAdded(snapshot);
  }, (error) => {
    console.warn('[FCM] Lỗi lắng nghe RTDB alerts:', error.message);
  });

  console.log('FallGuard FCM alert worker listening on RTDB /alerts');
  return () => ref.off('child_added');
}

module.exports = {
  FALL_ALERT_CHANNEL_ID,
  normalizeCameraId,
  collectAuthorizedTokens,
  buildFallFcmMessage,
  startFallAlertFcmWorker,
};
