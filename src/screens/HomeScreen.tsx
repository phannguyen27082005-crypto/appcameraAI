import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useApp } from '../context/AppContext';
import { colors } from '../theme/colors';

const cameras = Array.from({ length: 10 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return {
    id: `CAM-${number}`,
    name: index === 0 ? 'Camera gia đình' : `Camera ${number}`,
    room: index === 0 ? 'Phòng khách' : `Vị trí ${number}`,
    primary: index === 0,
  };
});

export function HomeScreen() {
  const { triggerEmergencyCall, events, unreadNotificationsCount, user } = useApp();
  const pendingCount = events.filter(event => event.status === 'pending').length;
  const greetingName = user.name.trim().split(/\s+/).slice(-1)[0] || 'bạn';

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.brandMark}>
            <Ionicons name="shield-checkmark" size={21} color={colors.white} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.eyebrow}>FALLGUARD · AN TOÀN GIA ĐÌNH</Text>
            <Text style={styles.greeting}>Xin chào, {greetingName}</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Mở thông báo"
            style={styles.notificationButton}
            onPress={() => router.push('/(tabs)/notifications')}
          >
            <Ionicons name="notifications-outline" size={21} color={colors.textPrimary} />
            {unreadNotificationsCount > 0 && <View style={styles.notificationDot} />}
          </TouchableOpacity>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroTopline}>
            <View style={styles.heroEyebrow}>
              <View style={styles.pulseDot} />
              <Text style={styles.heroEyebrowText}>GIÁM SÁT AN TOÀN</Text>
            </View>
            <Ionicons name="scan-outline" size={22} color="#B5CEC1" />
          </View>
          <Text style={styles.heroTitle}>An tâm hơn,{'\n'}từng khoảnh khắc.</Text>
          <Text style={styles.heroSubtitle}>Camera AI đồng hành cùng gia đình bạn.</Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.watchButton}
            activeOpacity={0.8}
            onPress={() => router.push({ pathname: '/camera/[cameraId]', params: { cameraId: 'CAM-01' } })}
          >
            <Ionicons name="play" size={15} color={colors.primaryDark} />
            <Text style={styles.watchButtonText}>Xem camera chính</Text>
            <Ionicons name="arrow-forward" size={16} color={colors.primaryDark} />
          </TouchableOpacity>
          <View style={styles.heroStats}>
            <View style={styles.heroStat}>
              <Text style={styles.heroStatValue}>10<Text style={styles.heroStatTotal}> / 10</Text></Text>
              <Text style={styles.heroStatLabel}>Kênh sẵn sàng (CAM-01 chính)</Text>
            </View>
            <View style={styles.statDivider} />
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.heroStat}
              onPress={() => router.push('/(tabs)/history')}
            >
              <Text style={[styles.heroStatValue, pendingCount > 0 && styles.pendingValue]}>
                {String(pendingCount).padStart(2, '0')}
              </Text>
              <Text style={styles.heroStatLabel}>Chờ xác nhận</Text>
            </TouchableOpacity>
          </View>
        </View>

        {pendingCount > 0 && (
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.alertBanner}
            activeOpacity={0.8}
            onPress={() => router.push('/(tabs)/history')}
          >
            <View style={styles.alertIcon}>
              <Ionicons name="warning" size={19} color={colors.alertRed} />
            </View>
            <View style={styles.alertCopy}>
              <Text style={styles.alertTitle}>Cảnh báo cần xác nhận</Text>
              <Text style={styles.alertSubtitle}>{pendingCount} sự kiện đang chờ bạn kiểm tra</Text>
            </View>
            <Ionicons name="chevron-forward" size={19} color={colors.alertRed} />
          </TouchableOpacity>
        )}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Camera của bạn</Text>
            <Text style={styles.sectionSubtitle}>Chạm vào camera 1–10 để xem video trực tiếp</Text>
          </View>
          <View style={styles.cameraCount}>
            <Text style={styles.cameraCountText}>10 CAMERA</Text>
          </View>
        </View>

        <View style={styles.cameraGrid}>
          {cameras.map(camera => {
            const hasPendingFall = events.some(
              e => e.status === 'pending' && (e.cameraId ? e.cameraId === camera.id : e.title.toUpperCase().includes(camera.id))
            );
            return (
              <TouchableOpacity
                key={camera.id}
                accessibilityRole="button"
                accessibilityLabel={`${camera.name}, ${camera.primary ? 'nguồn phát chính' : 'chờ thiết bị phát'}, chạm để xem trực tiếp`}
                accessibilityHint="Mở màn hình xem trực tiếp camera"
                activeOpacity={0.76}
                style={[
                  styles.cameraCard,
                  camera.primary && styles.cameraCardConfigured,
                  hasPendingFall && styles.cameraCardAlert,
                ]}
                onPress={() => router.push({ pathname: '/camera/[cameraId]', params: { cameraId: camera.id } })}
              >
                <View style={styles.cameraCardTop}>
                  <View
                    style={[
                      styles.cameraIcon,
                      camera.primary && styles.cameraIconConfigured,
                      hasPendingFall && styles.cameraIconAlert,
                    ]}
                  >
                    <Ionicons
                      name={hasPendingFall ? 'warning' : 'videocam'}
                      size={20}
                      color={hasPendingFall ? colors.alertRed : camera.primary ? colors.primary : colors.textSecondary}
                    />
                  </View>
                  <Ionicons name="arrow-up-right-box" size={17} color={colors.textLight} />
                </View>
                <Text style={styles.cameraId}>{camera.id}</Text>
                <Text style={styles.cameraName} numberOfLines={1}>{camera.name}</Text>
                <View style={styles.cameraLocation}>
                  <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                  <Text style={styles.cameraRoom} numberOfLines={1}>{camera.room}</Text>
                </View>
                <View style={styles.cameraStatus}>
                  <View
                    style={[
                      styles.statusDot,
                      hasPendingFall
                        ? styles.statusAlert
                        : camera.primary
                          ? styles.statusConfigured
                          : styles.statusReady,
                    ]}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      camera.primary && styles.statusConfiguredText,
                      hasPendingFall && styles.statusAlertText,
                    ]}
                  >
                    {hasPendingFall ? 'Cảnh báo té ngã!' : camera.primary ? 'Đang phát chính' : 'Chạm để xem live'}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Gọi người thân khẩn cấp"
          style={styles.emergencyButton}
          activeOpacity={0.82}
          onPress={triggerEmergencyCall}
        >
          <View style={styles.emergencyIcon}>
            <Ionicons name="call" size={17} color={colors.white} />
          </View>
          <View style={styles.emergencyCopy}>
            <Text style={styles.emergencyTitle}>Cần trợ giúp ngay?</Text>
            <Text style={styles.emergencySubtitle}>Gọi người thân khẩn cấp</Text>
          </View>
          <Ionicons name="arrow-forward" size={19} color={colors.white} />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  brandMark: { width: 43, height: 43, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, marginLeft: 11 },
  eyebrow: { color: colors.primary, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  greeting: { marginTop: 4, color: colors.textPrimary, fontSize: 15, fontWeight: '800' },
  notificationButton: { width: 42, height: 42, borderRadius: 15, backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder, alignItems: 'center', justifyContent: 'center' },
  notificationDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.alertRed, borderWidth: 1, borderColor: colors.cardBackground },
  hero: { padding: 20, borderRadius: 24, backgroundColor: colors.primaryDark, marginBottom: 17 },
  heroTopline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  pulseDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#67D7A1' },
  heroEyebrowText: { color: '#B4CFC2', fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  heroTitle: { marginTop: 17, color: colors.white, fontSize: 25, lineHeight: 31, fontWeight: '800', letterSpacing: -0.5 },
  heroSubtitle: { marginTop: 7, color: '#C0D1C9', fontSize: 12, lineHeight: 18 },
  watchButton: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 14, backgroundColor: '#D8F0E3', marginTop: 16 },
  watchButtonText: { color: colors.primaryDark, fontSize: 13, fontWeight: '800' },
  heroStats: { flexDirection: 'row', alignItems: 'center', marginTop: 17, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#FFFFFF22' },
  heroStat: { flex: 1 },
  heroStatValue: { color: colors.white, fontSize: 19, fontWeight: '800' },
  heroStatTotal: { color: '#AFC4B9', fontSize: 12, fontWeight: '600' },
  heroStatLabel: { marginTop: 3, color: '#AFC4B9', fontSize: 10, fontWeight: '600' },
  pendingValue: { color: '#FF9D8E' },
  statDivider: { width: 1, height: 31, marginHorizontal: 15, backgroundColor: '#FFFFFF26' },
  alertBanner: { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 17, backgroundColor: colors.alertRedSurface, borderWidth: 1, borderColor: colors.alertRedBorder, marginBottom: 20 },
  alertIcon: { width: 39, height: 39, borderRadius: 13, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  alertCopy: { flex: 1 },
  alertTitle: { color: colors.alertRed, fontSize: 12, fontWeight: '800' },
  alertSubtitle: { marginTop: 4, color: colors.textSecondary, fontSize: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { color: colors.textPrimary, fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  sectionSubtitle: { marginTop: 4, color: colors.textSecondary, fontSize: 11 },
  cameraCount: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 10, backgroundColor: colors.primarySurface },
  cameraCountText: { color: colors.primary, fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  cameraGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  cameraCard: { width: '48.5%', minHeight: 151, padding: 13, borderRadius: 18, backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.cardBorder },
  cameraCardConfigured: { borderColor: '#BBD7C7', backgroundColor: '#FCFEFC' },
  cameraCardAlert: { borderColor: colors.alertRedBorder, backgroundColor: colors.alertRedSurface },
  cameraCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cameraIcon: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#F1F4F2', alignItems: 'center', justifyContent: 'center' },
  cameraIconConfigured: { backgroundColor: colors.primarySurface },
  cameraIconAlert: { backgroundColor: '#FFE3DF' },
  cameraId: { marginTop: 9, color: colors.textMuted, fontSize: 9, fontWeight: '800', letterSpacing: 0.7 },
  cameraName: { marginTop: 3, color: colors.textPrimary, fontSize: 12, fontWeight: '700' },
  cameraLocation: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  cameraRoom: { color: colors.textMuted, fontSize: 10 },
  cameraStatus: { flexDirection: 'row', alignItems: 'center', marginTop: 9 },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
  statusConfigured: { backgroundColor: colors.successGreen },
  statusReady: { backgroundColor: colors.warningOrange },
  statusAlert: { backgroundColor: colors.alertRed },
  statusText: { color: colors.textSecondary, fontSize: 9, fontWeight: '600' },
  statusConfiguredText: { color: colors.successGreen },
  statusAlertText: { color: colors.alertRed, fontWeight: '800' },
  emergencyButton: { minHeight: 66, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.alertRed, marginTop: 18 },
  emergencyIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#FFFFFF24', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  emergencyCopy: { flex: 1 },
  emergencyTitle: { color: colors.white, fontSize: 13, fontWeight: '800' },
  emergencySubtitle: { marginTop: 3, color: '#FFE1DD', fontSize: 10 },
});
