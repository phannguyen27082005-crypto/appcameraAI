const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function loadFallAlertService({ platform = 'android', permissionStatus = 'granted' } = {}) {
  const channelCalls = [];
  const scheduledCalls = [];
  const vibrationCalls = [];
  let cancelledCount = 0;

  const output = ts.transpileModule(fs.readFileSync('src/services/fallAlertService.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;

  const rnMock = {
    Platform: { OS: platform },
    Vibration: {
      vibrate: (pattern, repeat) => vibrationCalls.push({ pattern, repeat }),
      cancel: () => { cancelledCount++; },
    },
  };

  const notifMock = {
    AndroidAudioContentType: { SONIFICATION: 4 },
    AndroidAudioUsage: { ALARM: 4 },
    AndroidImportance: { MAX: 7 },
    AndroidNotificationPriority: { MAX: 'max' },
    AndroidNotificationVisibility: { PUBLIC: 1 },
    SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
    getDevicePushTokenAsync: async () => ({ type: 'android', data: 'fcm-test-token' }),
    getPermissionsAsync: async () => ({ status: permissionStatus }),
    requestPermissionsAsync: async () => ({ status: permissionStatus }),
    scheduleNotificationAsync: async (req) => { scheduledCalls.push(req); return 'notif-1'; },
    setNotificationChannelAsync: async (id, opts) => { channelCalls.push({ id, opts }); return null; },
    setNotificationHandler: () => {},
  };

  const firebaseMock = {
    firebaseService: {
      registerPushToken: async () => true,
    },
  };

  const context = {
    exports: {},
    console,
    setTimeout,
    clearTimeout,
    require: (name) => {
      if (name === 'react-native') return rnMock;
      if (name === 'expo-notifications') return notifMock;
      if (name === './firebaseService') return firebaseMock;
      throw new Error(`Unexpected require: ${name}`);
    },
  };
  vm.runInNewContext(output, context);
  return {
    service: context.exports,
    channelCalls,
    scheduledCalls,
    vibrationCalls,
    getCancelledCount: () => cancelledCount,
  };
}

test('creates Android ALARM notification channel with custom sound and strong vibration', async () => {
  const { service, channelCalls } = loadFallAlertService();
  const ok = await service.ensureNotificationPermission();
  assert.equal(ok, true);
  assert.equal(channelCalls.length, 2);
  assert.equal(channelCalls[0].id, 'fall-alerts-alarm-v1');
  assert.equal(channelCalls[1].id, 'fall-alerts');
  for (const call of channelCalls) {
    assert.equal(call.opts.sound, 'fall_alarm.wav');
    assert.equal(call.opts.audioAttributes.usage, 4);
    assert.equal(call.opts.audioAttributes.flags.enforceAudibility, true);
    assert.equal(call.opts.bypassDnd, true);
    assert.ok(Array.isArray(call.opts.vibrationPattern));
  }
});

test('schedules fall notification with deduplicated ID, alarm channel, and camera route data', async () => {
  const { service, scheduledCalls } = loadFallAlertService();
  await service.showFallLocalNotification({
    title: 'Alert',
    body: 'Fall detected',
    eventId: 'evt_1',
    cameraId: 'cam-04',
  });
  assert.equal(scheduledCalls.length, 1);
  assert.equal(scheduledCalls[0].identifier, 'fall_evt_1');
  assert.equal(scheduledCalls[0].content.sound, 'fall_alarm.wav');
  assert.equal(scheduledCalls[0].content.data.cameraId, 'CAM-04');
  assert.equal(scheduledCalls[0].trigger.channelId, 'fall-alerts-alarm-v1');
});

test('continuous fall vibration starts repeating and cancels cleanly on acknowledgement', () => {
  const { service, vibrationCalls, getCancelledCount } = loadFallAlertService();
  service.startContinuousFallVibration(10000);
  assert.equal(vibrationCalls.length, 1);
  assert.equal(vibrationCalls[0].repeat, true);
  service.stopFallVibration();
  assert.ok(getCancelledCount() >= 2);
});

test('extracts and normalizes CAM-01..CAM-10 and legacy CAM from notification payloads', () => {
  const { service } = loadFallAlertService();
  assert.equal(service.extractAlertCameraId({ cameraId: 'CAM' }), 'CAM-01');
  assert.equal(service.extractAlertCameraId({ camera_id: 'cam-10' }), 'CAM-10');
  assert.equal(service.extractAlertCameraId({ camera_id: 'camera_01' }), 'CAM-01');
  assert.equal(service.extractAlertCameraId({ camera_id: 'camera_09' }), 'CAM-09');
  assert.equal(service.extractAlertCameraId({ cameraId: 'CAM-11' }), null);
  assert.equal(service.extractAlertCameraId({ cameraId: 'CAM-00' }), null);
  assert.equal(service.extractAlertCameraId(null), null);
});

