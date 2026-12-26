import { Platform, Vibration } from 'react-native';
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  AndroidNotificationPriority,
  AndroidNotificationVisibility,
  SchedulableTriggerInputTypes,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { firebaseService } from './firebaseService';

// New channel ID ensures Android applies custom alarm sound + vibration instead of cached defaults.
export const FALL_ALERT_CHANNEL_ID = 'fall-alerts-alarm-v1';
export const LEGACY_FALL_ALERT_CHANNEL_ID = 'fall-alerts';
export const FALL_ALERT_SOUND_FILE = 'fall_alarm.wav';
export const FALL_ALERT_VIBRATION_PATTERN = [0, 450, 150, 450, 150, 700, 150, 450, 150, 700];

export interface PushRegistrationResult {
  success: boolean;
  message: string;
}

let handlerConfigured = false;
let vibrationStopTimer: ReturnType<typeof setTimeout> | null = null;

function configureHandler() {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export function extractAlertCameraId(data?: Record<string, unknown> | null): string | null {
  if (!data) return null;
  const raw = typeof data.cameraId === 'string'
    ? data.cameraId
    : typeof data.camera_id === 'string'
      ? data.camera_id
      : '';
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'CAM') return 'CAM-01';
  const match = /^(?:CAMERA|CAM)[_-]?0?([1-9]|10)$/.exec(normalized);
  if (!match) return null;
  return `CAM-${match[1].padStart(2, '0')}`;
}

export function startContinuousFallVibration(maxDurationMs = 30000): void {
  if (Platform.OS === 'web') return;
  try {
    if (vibrationStopTimer) {
      clearTimeout(vibrationStopTimer);
      vibrationStopTimer = null;
    }
    Vibration.cancel();
    Vibration.vibrate(FALL_ALERT_VIBRATION_PATTERN, true);
    vibrationStopTimer = setTimeout(() => {
      vibrationStopTimer = null;
      Vibration.cancel();
    }, maxDurationMs);
  } catch (error) {
    console.warn('[NOTIF] Không thể kích hoạt rung cảnh báo:', error);
  }
}

export function stopFallVibration(): void {
  if (Platform.OS === 'web') return;
  if (vibrationStopTimer) {
    clearTimeout(vibrationStopTimer);
    vibrationStopTimer = null;
  }
  try {
    Vibration.cancel();
  } catch {}
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureHandler();
  try {
    if (Platform.OS === 'android') {
      const baseChannelConfig = {
        description: 'Kênh chuông báo động và rung liên hồi khi phát hiện té ngã.',
        importance: AndroidImportance.MAX,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
        showBadge: true,
        enableVibrate: true,
        enableLights: true,
        vibrationPattern: FALL_ALERT_VIBRATION_PATTERN,
        lightColor: '#EF4444',
        sound: FALL_ALERT_SOUND_FILE,
        audioAttributes: {
          usage: AndroidAudioUsage.ALARM,
          contentType: AndroidAudioContentType.SONIFICATION,
          flags: {
            enforceAudibility: true,
            requestHardwareAudioVideoSynchronization: false,
          },
        },
      };
      await setNotificationChannelAsync(FALL_ALERT_CHANNEL_ID, {
        name: 'Cảnh báo té ngã khẩn cấp',
        ...baseChannelConfig,
      });
      // Register legacy channel ID too so un-updated servers still play the alarm sound on fresh installs.
      await setNotificationChannelAsync(LEGACY_FALL_ALERT_CHANNEL_ID, {
        name: 'Cảnh báo té ngã (máy chủ cũ)',
        ...baseChannelConfig,
      });
    }
    const existing = await getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const requested = await requestPermissionsAsync();
    return requested.status === 'granted';
  } catch (error) {
    console.warn('[NOTIF] Không thể xin quyền thông báo:', error);
    return false;
  }
}

export async function showFallLocalNotification(params: {
  title: string;
  body: string;
  eventId: string;
  cameraId?: string;
}): Promise<void> {
  if (Platform.OS === 'web') return;
  const granted = await ensureNotificationPermission();
  if (!granted) return;
  try {
    const normalizedCam = extractAlertCameraId({ cameraId: params.cameraId }) || 'CAM-01';
    await scheduleNotificationAsync({
      identifier: params.eventId ? `fall_${params.eventId}` : undefined,
      content: {
        title: params.title,
        body: params.body,
        sound: FALL_ALERT_SOUND_FILE,
        priority: AndroidNotificationPriority.MAX,
        vibrate: FALL_ALERT_VIBRATION_PATTERN,
        color: '#D34032',
        sticky: true,
        autoDismiss: false,
        interruptionLevel: 'timeSensitive',
        data: {
          type: 'fall_alert',
          eventId: params.eventId,
          cameraId: normalizedCam,
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: FALL_ALERT_CHANNEL_ID } : null,
    });
  } catch (error) {
    console.warn('[NOTIF] Không thể hiển thị thông báo té ngã:', error);
  }
}

export async function scheduleTestFallAlarmNotification(delaySeconds = 0): Promise<{
  ok: boolean;
  message: string;
}> {
  if (Platform.OS === 'web') {
    return { ok: false, message: 'Thông báo chuông & rung chỉ hoạt động trên điện thoại.' };
  }
  const granted = await ensureNotificationPermission();
  if (!granted) {
    return {
      ok: false,
      message: 'Chưa có quyền thông báo. Hãy cấp quyền thông báo cho FallGuard trong Cài đặt.',
    };
  }
  try {
    const trigger = delaySeconds > 0
      ? {
          type: SchedulableTriggerInputTypes.TIME_INTERVAL as const,
          seconds: delaySeconds,
          channelId: FALL_ALERT_CHANNEL_ID,
        }
      : Platform.OS === 'android'
        ? { channelId: FALL_ALERT_CHANNEL_ID }
        : null;

    await scheduleNotificationAsync({
      content: {
        title: '🚨 THỬ BÁO ĐỘNG TÉ NGÃ (CAM-01)',
        body: 'Kiểm tra chuông báo động mức Alarm và rung liên hồi khi chạy nền.',
        sound: FALL_ALERT_SOUND_FILE,
        priority: AndroidNotificationPriority.MAX,
        vibrate: FALL_ALERT_VIBRATION_PATTERN,
        color: '#D34032',
        interruptionLevel: 'timeSensitive',
        data: {
          type: 'fall_alert',
          cameraId: 'CAM-01',
          isTest: true,
        },
      },
      trigger,
    });

    if (delaySeconds <= 0) {
      startContinuousFallVibration(8000);
    }

    return {
      ok: true,
      message: delaySeconds > 0
        ? `Đã hẹn báo động sau ${delaySeconds} giây. Hãy khóa màn hình hoặc thoát ra ngoài để kiểm tra thông báo nền.`
        : 'Đã phát thông báo chuông báo động và rung thử nghiệm.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Không thể phát thông báo thử nghiệm.',
    };
  }
}

export async function registerDevicePushToken(): Promise<PushRegistrationResult> {
  if (Platform.OS !== 'android') {
    await ensureNotificationPermission();
    return { success: false, message: 'Đăng ký FCM hiện chỉ được cấu hình cho Android.' };
  }
  const granted = await ensureNotificationPermission();
  if (!granted) {
    return {
      success: false,
      message: 'Chưa có quyền thông báo. Hãy bật quyền thông báo FallGuard trong Cài đặt điện thoại.',
    };
  }
  try {
    const tokenResult = await getDevicePushTokenAsync();
    if (tokenResult.type !== 'android') {
      return { success: false, message: 'Thiết bị không trả về FCM token Android.' };
    }
    const token = typeof tokenResult.data === 'string' ? tokenResult.data.trim() : '';
    if (!token) {
      return { success: false, message: 'Firebase không trả về FCM token cho thiết bị.' };
    }
    const saved = await firebaseService.registerPushToken(token);
    if (!saved) {
      return {
        success: false,
        message: 'Không lưu được FCM token. Hãy đăng nhập Firebase rồi kiểm tra quyền Firestore.',
      };
    }
    return { success: true, message: 'Đã cấp quyền, tạo kênh báo động Alarm và đăng ký FCM thành công.' };
  } catch (error) {
    console.warn('[FCM] Bỏ qua đăng ký device push token:', error);
    return {
      success: false,
      message: error instanceof Error
        ? `Không đăng ký được FCM: ${error.message}`
        : 'Không đăng ký được FCM. Kiểm tra cấu hình Firebase và thử lại.',
    };
  }
}
