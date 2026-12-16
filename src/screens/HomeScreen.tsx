import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LiveKitViewer } from '../components/LiveKitViewer';
import { useApp } from '../context/AppContext';
import { colors } from '../theme/colors';
import { router } from 'expo-router';

export function HomeScreen({ isFocused = true }: { isFocused?: boolean }) {
  const { triggerEmergencyCall } = useApp();
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  return <View style={styles.container}>
    <View style={styles.header}><Text style={styles.title}>Camera</Text><Text style={styles.subtitle}>Theo dõi người thân trực tiếp</Text></View>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.cameraHeader}>
        <View><Text style={styles.name}>Camera gia đình</Text><Text style={styles.subtitle}>CAM-01</Text></View>
        <View style={styles.status}><View style={[styles.dot, { backgroundColor: status === 'connected' ? colors.successGreen : colors.textMuted }]} /><Text style={styles.statusText}>{status === 'connected' ? 'Trực tuyến' : status === 'connecting' ? 'Đang kết nối' : 'Chưa kết nối'}</Text></View>
      </View>
      <LiveKitViewer cameraId="CAM-01" isFocused={isFocused} onStatus={setStatus} />
      <TouchableOpacity accessibilityRole="button" style={styles.connectionSettings} onPress={() => router.push('/camera-server')}>
        <Ionicons name="settings-outline" size={18} color={colors.primary} /><Text style={styles.connectionText}>Cài đặt kết nối</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Gọi người thân" style={styles.call} onPress={triggerEmergencyCall} activeOpacity={0.8}>
        <Ionicons name="call" size={22} color={colors.white} /><Text style={styles.callText}>Gọi người thân</Text>
      </TouchableOpacity>
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { padding: 20 }, title: { fontSize: 26, fontWeight: '800', color: colors.textPrimary },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 5 },
  content: { paddingHorizontal: 20, paddingBottom: 28 },
  cameraHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  name: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 }, dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, color: colors.textSecondary },
  call: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, borderRadius: 16, padding: 18, marginTop: 24 },
  callText: { fontSize: 16, fontWeight: '700', color: colors.white },
  connectionSettings: { minHeight: 44, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  connectionText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
});
