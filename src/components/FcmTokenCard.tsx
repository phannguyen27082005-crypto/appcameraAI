import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { colors } from '../theme/colors';

export function FcmTokenCard() {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const pending = useRef(false);

  const getToken = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setToken('');
    setMessage('');
    try {
      const Notifications = await import('expo-notifications');
      // Android 13 requires a channel before requesting notification permission.
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Thông báo',
        importance: Notifications.AndroidImportance.HIGH,
      });
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) {
        permission = await Notifications.requestPermissionsAsync();
      }
      if (!permission.granted) {
        setMessage('Hãy bật quyền thông báo cho app trong Cài đặt điện thoại rồi thử lại.');
        return;
      }
      // On Android this is an FCM token; on iOS it would be an APNs token.
      const result = await Notifications.getDevicePushTokenAsync();
      if (result.type !== 'android' || typeof result.data !== 'string' || !result.data) {
        throw new Error('Thiết bị không trả về FCM token hợp lệ.');
      }
      setToken(result.data);
    } catch (error) {
      setMessage(
        'Không lấy được token. Cần bản build Android riêng có cấu hình google-services.json; Expo Go không hỗ trợ. Kiểm tra kết nối mạng rồi thử lại.\n' +
        (error instanceof Error ? error.message : String(error)),
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const copyToken = async () => {
    try {
      await Clipboard.setStringAsync(token);
      setMessage('Đã sao chép token. Dán vào FCM registration token trong Firebase để gửi thử.');
    } catch {
      setMessage('Không sao chép được. Nhấn giữ chuỗi token để sao chép thủ công.');
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>FCM Registration Token</Text>
      <Text style={styles.description}>
        {Platform.OS === 'android'
          ? 'Lấy token của thiết bị này để gửi thông báo thử từ Firebase.'
          : 'Tính năng lấy FCM token này chỉ hỗ trợ bản app Android.'}
      </Text>
      {Platform.OS === 'android' && (
        <TouchableOpacity accessibilityRole="button" disabled={busy}
          accessibilityState={{ disabled: busy, busy }}
          style={[styles.button, busy && styles.disabled]} onPress={getToken}>
          <Text style={styles.buttonText}>{busy ? 'Đang lấy token…' : 'Lấy FCM token'}</Text>
        </TouchableOpacity>
      )}
      {!!token && (
        <>
          <Text selectable style={styles.token}>{token}</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={copyToken}>
            <Text style={styles.buttonText}>Sao chép token</Text>
          </TouchableOpacity>
        </>
      )}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.description}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF', marginBottom: 16, gap: 12 },
  title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  description: { fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  button: { minHeight: 44, padding: 12, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '600' },
  disabled: { opacity: 0.5 },
  token: { fontSize: 12, lineHeight: 18, color: colors.textPrimary },
});
