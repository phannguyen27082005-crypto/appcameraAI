import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  registerDevicePushToken,
  scheduleTestFallAlarmNotification,
  stopFallVibration,
} from '../services/fallAlertService';
import { colors } from '../theme/colors';

export function FcmTokenCard() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [vibrating, setVibrating] = useState(false);
  const pending = useRef(false);

  const register = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await registerDevicePushToken();
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không đăng ký được FCM. Hãy thử lại.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const triggerTest = async (delaySeconds: number) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await scheduleTestFallAlarmNotification(delaySeconds);
      if (result.ok && delaySeconds <= 0) setVibrating(true);
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể thử chuông báo động.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const handleStopVibration = () => {
    stopFallVibration();
    setVibrating(false);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Thông báo nền FCM & Chuông báo động</Text>
      <Text style={styles.description}>
        {Platform.OS === 'android'
          ? 'Kênh báo động khẩn cấp sử dụng âm lượng Alarm, còi cảnh báo riêng và rung liên hồi ngay cả khi chạy nền hoặc khóa màn hình (cần bản APK mới).'
          : 'Đăng ký nhận thông báo FCM hiện được cấu hình cho Android.'}
      </Text>
      {Platform.OS === 'android' && (
        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            accessibilityState={{ disabled: busy, busy }}
            style={[styles.button, busy && styles.disabled]}
            onPress={() => void register()}
          >
            <Text style={styles.buttonText}>{busy ? 'Đang kiểm tra…' : 'Kiểm tra và đăng ký lại FCM'}</Text>
          </TouchableOpacity>
          <View style={styles.row}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              style={[styles.secondaryButton, busy && styles.disabled]}
              onPress={() => void triggerTest(0)}
            >
              <Text style={styles.secondaryButtonText}>Thử chuông & rung ngay</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={busy}
              style={[styles.secondaryButton, busy && styles.disabled]}
              onPress={() => void triggerTest(5)}
            >
              <Text style={styles.secondaryButtonText}>Thử nền sau 5 giây</Text>
            </TouchableOpacity>
          </View>
          {vibrating && (
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.stopButton}
              onPress={handleStopVibration}
            >
              <Text style={styles.stopButtonText}>Tắt rung thử nghiệm</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.description}>{message}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF', marginBottom: 16, gap: 12 },
  title: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  description: { fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  actions: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  button: { minHeight: 44, padding: 12, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '600' },
  secondaryButton: { flex: 1, minHeight: 44, padding: 10, borderRadius: 10, backgroundColor: colors.alertRedSurface, borderWidth: 1, borderColor: colors.alertRedBorder, alignItems: 'center', justifyContent: 'center' },
  secondaryButtonText: { color: colors.alertRed, fontWeight: '700', fontSize: 12, textAlign: 'center' },
  stopButton: { minHeight: 40, padding: 10, borderRadius: 10, backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center' },
  stopButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  disabled: { opacity: 0.5 },
});
