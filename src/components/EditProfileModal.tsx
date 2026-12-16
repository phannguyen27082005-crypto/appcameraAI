import React, { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { colors } from '../theme/colors';

export function EditProfileModal({ onClose }: { onClose: () => void }) {
  const { user, updatePersonalProfile } = useApp();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const save = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await updatePersonalProfile({ name, phone }); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không lưu được thông tin. Vui lòng thử lại.'); }
    finally { pending.current = false; setBusy(false); }
  };
  return <Modal visible animationType="slide" onRequestClose={() => { if (!busy) onClose(); }}>
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={styles.title}>Chỉnh sửa thông tin</Text>
          <Text style={styles.hint}>Thông tin được lưu cho tài khoản này trên thiết bị hiện tại.</Text>
          <Text style={styles.label}>Họ và tên</Text>
          <TextInput accessibilityLabel="Họ và tên" style={styles.input} value={name} onChangeText={setName} maxLength={100} autoCapitalize="words" editable={!busy} autoComplete="name" />
          <Text style={styles.label}>Số điện thoại</Text>
          <TextInput accessibilityLabel="Số điện thoại" style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={24} editable={!busy} placeholder="Nhập số điện thoại" />
          <Text style={styles.label}>Email</Text>
          <View style={styles.readonly}><Text selectable style={styles.email}>{user.email}</Text></View>
          <Text style={styles.hint}>Email đăng nhập không thể chỉnh sửa tại đây.</Text>
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => void save()} style={[styles.save, busy && { opacity: 0.6 }]}>{busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Lưu thay đổi</Text>}</TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={onClose} style={styles.cancel}><Text style={styles.cancelText}>Hủy</Text></TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background }, content: { padding: 24 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  hint: { fontSize: 13, lineHeight: 20, color: colors.textSecondary, marginTop: 10 },
  label: { color: colors.textPrimary, fontWeight: '600', marginTop: 24, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 12, backgroundColor: colors.white, padding: 14, fontSize: 16, color: colors.textPrimary },
  readonly: { padding: 14, borderRadius: 12, backgroundColor: colors.divider }, email: { color: colors.textSecondary, fontSize: 16 },
  error: { color: colors.alertRed, marginTop: 16 }, save: { backgroundColor: colors.primary, padding: 17, borderRadius: 12, alignItems: 'center', marginTop: 28 },
  saveText: { color: colors.white, fontSize: 16, fontWeight: '700' }, cancel: { padding: 17, alignItems: 'center' }, cancelText: { color: colors.textSecondary, fontSize: 16 },
});
