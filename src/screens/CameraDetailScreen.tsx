import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LiveKitViewer } from '../components/LiveKitViewer';
import { useApp } from '../context/AppContext';
import { colors } from '../theme/colors';
import { expectedRoomForCamera } from '../utils/cameraPlayback';

type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

const validCameraId = /^CAM-(?:0[1-9]|10)$/;
const ALL_CAMERA_IDS = Array.from({ length: 10 }, (_, i) => `CAM-${String(i + 1).padStart(2, '0')}`);

export function CameraDetailScreen({ cameraId, isFocused }: { cameraId?: string; isFocused: boolean }) {
  const normalizedId = cameraId?.toUpperCase() === 'CAM' ? 'CAM-01' : cameraId?.toUpperCase();
  const valid = normalizedId ? validCameraId.test(normalizedId) : false;
  const isPrimaryCam = normalizedId === 'CAM-01';
  const [statusByCamera, setStatusByCamera] = useState<{ cameraId: string; status: ConnectionStatus }>({
    cameraId: normalizedId || 'CAM-01',
    status: 'connecting',
  });
  const { events, triggerEmergencyCall, verifyEvent } = useApp();

  if (!valid || !normalizedId) {
    return (
      <View style={styles.container}>
        <TouchableOpacity accessibilityRole="button" style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={21} color={colors.textPrimary} />
          <Text style={styles.backText}>Quay lại danh sách</Text>
        </TouchableOpacity>
        <View style={styles.emptyState}>
          <Ionicons name="videocam-off-outline" size={38} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Không tìm thấy camera</Text>
          <Text style={styles.emptyDescription}>Mã camera không hợp lệ. Hãy chọn camera từ CAM-01 đến CAM-10.</Text>
        </View>
      </View>
    );
  }

  const status: ConnectionStatus = statusByCamera.cameraId === normalizedId ? statusByCamera.status : 'connecting';
  const setStatus = (nextStatus: ConnectionStatus) => {
    setStatusByCamera({ cameraId: normalizedId, status: nextStatus });
  };

  const cameraNumber = normalizedId.slice(-2);
  const cameraName = isPrimaryCam ? 'Camera gia đình' : `Camera ${cameraNumber}`;
  const roomName = expectedRoomForCamera(normalizedId) || 'fallguard-cam01';
  const pendingEvent = events.find(
    event => event.status === 'pending' && (event.cameraId ? event.cameraId === normalizedId : event.title.toUpperCase().includes(normalizedId))
  ) || events.find(event => event.status === 'pending');

  const activeAlertText = pendingEvent
    ? `🚨 CẢNH BÁO TÉ NGÃ: ${pendingEvent.room} (${pendingEvent.confidencePercent}%)`
    : null;

  const statusText = status === 'connected' ? 'Đang trực tuyến' : status === 'connecting' ? 'Đang kết nối' : 'Chưa kết nối';
  const statusColor = status === 'connected' ? colors.successGreen : status === 'connecting' ? colors.warningOrange : colors.textMuted;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topNav}>
          <TouchableOpacity accessibilityRole="button" style={styles.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={21} color={colors.textPrimary} />
            <Text style={styles.backText}>Danh sách camera</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Cài đặt máy chủ kết nối"
            style={styles.serverBtn}
            onPress={() => router.push('/camera-server')}
          >
            <Ionicons name="settings-outline" size={16} color={colors.primary} />
            <Text style={styles.serverBtnText}>Máy chủ</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.switcherRow}>
          {ALL_CAMERA_IDS.map((id, idx) => {
            const active = id === normalizedId;
            const hasAlert = events.some(e => e.status === 'pending' && (e.cameraId ? e.cameraId === id : e.title.toUpperCase().includes(id)));
            return (
              <TouchableOpacity
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.switchPill, active && styles.switchPillActive, hasAlert && styles.switchPillAlert]}
                onPress={() => {
                  if (!active) router.replace({ pathname: '/camera/[cameraId]', params: { cameraId: id } });
                }}
              >
                <Text style={[styles.switchPillText, active && styles.switchPillTextActive, hasAlert && !active && styles.switchPillTextAlert]}>
                  Cam {idx + 1}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.titleRow}>
          <View style={styles.titleIcon}>
            <Ionicons name="videocam" size={22} color={colors.primary} />
          </View>
          <View style={styles.titleText}>
            <Text style={styles.title}>{cameraName}</Text>
            <Text style={styles.subtitle}>
              {normalizedId} · {isPrimaryCam ? 'Phòng khách' : `Vị trí ${cameraNumber}`} · Phòng {roomName}
            </Text>
          </View>
        </View>

        {pendingEvent && (
          <View style={styles.fallAlertBox}>
            <View style={styles.fallAlertHeader}>
              <Ionicons name="warning" size={20} color={colors.alertRed} />
              <Text style={styles.fallAlertTitle}>{pendingEvent.title}</Text>
            </View>
            <Text style={styles.fallAlertBody}>
              Vị trí: {pendingEvent.room} · Độ tin cậy {pendingEvent.confidencePercent}% · {pendingEvent.timestamp}
            </Text>
            <View style={styles.fallAlertActions}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.safeBtn}
                onPress={() => verifyEvent(pendingEvent.id, true)}
              >
                <Text style={styles.safeBtnText}>Xác nhận an toàn</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.falseBtn}
                onPress={() => verifyEvent(pendingEvent.id, false)}
              >
                <Text style={styles.falseBtnText}>Báo động nhầm</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
          <View style={styles.liveBadge}>
            <View style={[styles.liveDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.liveBadgeText, { color: statusColor }]}>{status === 'connected' ? 'LIVE' : 'CAMERA'}</Text>
          </View>
        </View>

        <LiveKitViewer
          key={normalizedId}
          cameraId={normalizedId}
          isFocused={isFocused}
          activeAlertText={activeAlertText}
          onStatus={setStatus}
        />

        <View style={styles.infoCard}>
          <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
          <Text style={styles.infoText}>
            {isPrimaryCam
              ? 'Hình ảnh được truyền trực tiếp từ camera. App không bật camera hoặc micro của điện thoại.'
              : `Kênh ${normalizedId} (${roomName}) đã sẵn sàng kết nối trực tiếp. Khi thiết bị camera của vị trí này phát tín hiệu lên LiveKit, hình ảnh sẽ hiển thị ngay tại đây.`}
          </Text>
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Gọi người thân khẩn cấp"
          style={styles.emergencyButton}
          activeOpacity={0.82}
          onPress={triggerEmergencyCall}
        >
          <Ionicons name="call" size={19} color={colors.white} />
          <Text style={styles.emergencyButtonText}>Gọi người thân</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 12, paddingBottom: 30 },
  topNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  backButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9 },
  backText: { color: colors.textPrimary, fontSize: 14, fontWeight: '600' },
  serverBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.primarySurface },
  serverBtnText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  switcherRow: { gap: 8, paddingBottom: 14 },
  switchPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder },
  switchPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  switchPillAlert: { borderColor: colors.alertRed },
  switchPillText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  switchPillTextActive: { color: colors.white },
  switchPillTextAlert: { color: colors.alertRed },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  titleIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primarySurface, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  titleText: { flex: 1 },
  title: { color: colors.textPrimary, fontSize: 20, fontWeight: '800' },
  subtitle: { marginTop: 4, color: colors.textSecondary, fontSize: 12 },
  fallAlertBox: { padding: 14, borderRadius: 16, backgroundColor: colors.alertRedSurface, borderWidth: 1, borderColor: colors.alertRedBorder, marginBottom: 14, gap: 8 },
  fallAlertHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fallAlertTitle: { flex: 1, color: colors.alertRed, fontSize: 14, fontWeight: '800' },
  fallAlertBody: { color: colors.textPrimary, fontSize: 12, lineHeight: 18 },
  fallAlertActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  safeBtn: { flex: 1, minHeight: 40, borderRadius: 10, backgroundColor: colors.successGreen, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  safeBtnText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  falseBtn: { flex: 1, minHeight: 40, borderRadius: 10, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  falseBtnText: { color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.textMuted },
  statusText: { marginLeft: 7, flex: 1, fontSize: 12, fontWeight: '600' },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 12, backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, paddingHorizontal: 9, paddingVertical: 5 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  liveBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  infoCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 14, padding: 14, borderRadius: 15, backgroundColor: colors.primarySurface },
  infoText: { flex: 1, color: colors.primary, fontSize: 12, lineHeight: 18 },
  emergencyButton: { minHeight: 52, marginTop: 20, borderRadius: 16, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  emergencyButtonText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { marginTop: 14, color: colors.textPrimary, fontSize: 17, fontWeight: '700' },
  emptyDescription: { marginTop: 6, color: colors.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
