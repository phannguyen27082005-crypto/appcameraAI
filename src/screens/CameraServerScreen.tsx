import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { getLivekitOrigin, saveLivekitOrigin } from '../services/livekitService';
import { colors } from '../theme/colors';

export function CameraServerScreen() {
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    let mounted = true;
    getLivekitOrigin().then(value => { if (mounted) setAddress(value); })
      .catch(() => { if (mounted) setError('Nhập địa chỉ máy chủ để kết nối camera.'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; request.current?.abort(); request.current = null; };
  }, []);
  const save = async () => {
    if (saving || loading) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort(), 15000);
    setSaving(true); setError('');
    try {
      await saveLivekitOrigin(address, controller.signal);
      if (!controller.signal.aborted) router.replace('/');
    } catch (reason) {
      if (request.current === controller) setError(reason instanceof Error ? reason.message : 'Không lưu được cài đặt.');
    } finally { clearTimeout(timeout); if (request.current === controller) setSaving(false); }
  };
  return <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <TouchableOpacity accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}>
        <Text style={styles.link}>‹ Quay lại camera</Text>
      </TouchableOpacity>
      <Text style={styles.title}>Cài đặt kết nối</Text>
      <Text style={styles.description}>Cập nhật địa chỉ khi máy chủ camera thay đổi. Cài đặt chỉ áp dụng trên điện thoại này.</Text>
      <Text style={styles.label}>Địa chỉ máy chủ HTTPS</Text>
      <TextInput accessibilityLabel="Địa chỉ máy chủ HTTPS" style={styles.input} value={address} onChangeText={setAddress}
        placeholder="https://api.example.com" placeholderTextColor={colors.textMuted} autoCapitalize="none" autoCorrect={false}
        keyboardType="url" autoComplete="off" editable={!loading && !saving} returnKeyType="done" onSubmitEditing={() => void save()} />
      <Text style={styles.description}>Chỉ dùng địa chỉ do chủ camera cung cấp và bạn tin cậy. Sau khi lưu, app sẽ gửi thông tin xác thực phiên đăng nhập tới máy chủ này để kiểm tra quyền xem.</Text>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: loading || saving || !address.trim() }}
        disabled={loading || saving || !address.trim()} style={[styles.button, (loading || saving || !address.trim()) && styles.disabled]} onPress={() => void save()}>
        {loading || saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>Kiểm tra và lưu</Text>}
      </TouchableOpacity>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background }, content: { padding: 24, gap: 16 },
  back: { minHeight: 44, justifyContent: 'center' }, link: { color: colors.primary, fontSize: 16 },
  title: { fontSize: 26, fontWeight: '700', color: colors.textPrimary },
  description: { fontSize: 14, lineHeight: 22, color: colors.textSecondary }, label: { fontWeight: '600', color: colors.textPrimary, marginTop: 12 },
  input: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.inputBorder, backgroundColor: colors.inputBg, padding: 14, color: colors.textPrimary },
  error: { color: colors.alertRed, lineHeight: 22 }, button: { minHeight: 52, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' }, disabled: { opacity: 0.5 },
});
