import { Platform } from 'react-native';
import {
  AndroidImportance,
  AndroidNotificationVisibility,
  getDevicePushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { firebaseService } from './firebaseService';

export const FALL_ALERT_CHANNEL_ID = 'fall-alerts';

let handlerConfigured = false;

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

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureHandler();
  try {
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync(FALL_ALERT_CHANNEL_ID, {
        name: 'Cảnh báo té ngã khẩn cấp',
        importance: AndroidImportance.MAX,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
        showBadge: true,
        enableVibrate: true,
        vibrationPattern: [0, 350, 200, 350, 200, 500],
        lightColor: '#EF4444',
        sound: 'default',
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
}): Promise<void> {
  if (Platform.OS === 'web') return;
  const granted = await ensureNotificationPermission();
  if (!granted) return;
  try {
    await scheduleNotificationAsync({
      content: {
        title: params.title,
        body: params.body,
        sound: 'default',
        data: { eventId: params.eventId },
      },
      trigger: Platform.OS === 'android' ? { channelId: FALL_ALERT_CHANNEL_ID } : null,
    });
  } catch (error) {
    console.warn('[NOTIF] Không thể hiển thị thông báo té ngã:', error);
  }
}

export async function registerDevicePushToken(): Promise<void> {
  if (Platform.OS === 'web') return;
  const granted = await ensureNotificationPermission();
  if (!granted) return;
  try {
    const tokenResult = await getDevicePushTokenAsync();
    const token = typeof tokenResult.data === 'string' ? tokenResult.data.trim() : '';
    if (token) {
      await firebaseService.registerPushToken(token);
    }
  } catch (error) {
    console.warn('[FCM] Bỏ qua đăng ký device push token:', error);
  }
}
