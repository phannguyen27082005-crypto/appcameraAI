import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../context/AppContext';
import { livekitRequest } from '../services/livekitService';
import { colors } from '../theme/colors';

interface Props { token: string }

export function ShareInviteScreen({ token }: Props) {
  const { isAuthenticated, user } = useApp();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    state: 'error' | 'success';
    message: string;
  } | null>(null);
  const attempted = useRef('');
  const attemptKey = `${user.id}:${token}:${attempt}`;
  const currentResult = result?.key === attemptKey ? result : null;
  const state = !token ? 'error' : !isAuthenticated ? 'waiting' : currentResult?.state || 'loading';
  const message = !token ? 'Link chia sẻ không hợp lệ.' : currentResult?.message || '';

  useEffect(() => {
    if (!token || !isAuthenticated) return;
    if (attempted.current === attemptKey) return;
    attempted.current = attemptKey;
    let cancelled = false;
    let navigationTimer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);

    void livekitRequest<{ ok: boolean }>(
      'share-invites',
      user.id,
      controller.signal,
      'CAM-01',
      { action: 'redeem', token },
    ).then(() => {
      if (cancelled) return;
      setResult({ key: attemptKey, state: 'success', message: 'Đã nhận quyền xem camera. Đang mở mục Camera…' });
      navigationTimer = setTimeout(() => router.replace('/(tabs)'), 900);
    }).catch(error => {
      if (cancelled) return;
      setResult({
        key: attemptKey,
        state: 'error',
        message: error instanceof Error ? error.message : 'Không nhận được lời mời chia sẻ.',
      });
    }).finally(() => {
      clearTimeout(timer);
    });

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
      if (navigationTimer) clearTimeout(navigationTimer);
    };
  }, [attemptKey, isAuthenticated, token, user.id]);

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Lời mời xem camera</Text>
        {!isAuthenticated && <>
          <Text style={styles.message}>Đăng nhập hoặc tạo tài khoản FallGuard để nhận quyền xem camera được chia sẻ.</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => router.push('/login')}>
            <Text style={styles.buttonText}>Đăng nhập</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => router.push('/register')}>
            <Text style={styles.secondaryButtonText}>Tạo tài khoản</Text>
          </TouchableOpacity>
        </>}
        {isAuthenticated && state === 'loading' && <>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.message}>Đang xác nhận lời mời…</Text>
        </>}
        {isAuthenticated && state !== 'loading' && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
        {isAuthenticated && state === 'error' && (
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setAttempt(value => value + 1)}>
            <Text style={styles.buttonText}>Thử lại</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.white, borderRadius: 18, padding: 22, gap: 16 },
  title: { color: colors.textPrimary, fontSize: 22, fontWeight: '800' },
  message: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
  button: { minHeight: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { color: colors.white, fontWeight: '700', fontSize: 15 },
  secondaryButton: { minHeight: 48, borderRadius: 12, backgroundColor: colors.primarySurface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryButtonText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
});
