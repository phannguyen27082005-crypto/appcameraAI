import React, { lazy, Suspense, useEffect } from 'react';
import { ActivityIndicator, NativeModules, StyleSheet, Text, View } from 'react-native';

type Status = 'connecting' | 'connected' | 'disconnected';
interface Props { cameraId: string; isFocused?: boolean; activeAlertText?: string | null; onStatus: (status: Status) => void }

// Defer SDK evaluation: its NativeEventEmitter throws during import in Expo Go.
const NativeViewer = lazy(() => import('./LiveKitViewerNative').then(module => ({ default: module.LiveKitViewer })));

export function LiveKitViewer(props: Props) {
  const available = Boolean(NativeModules.LKRNWebRTCModule);
  const { onStatus } = props;
  useEffect(() => {
    if (!available) onStatus('disconnected');
  }, [available, onStatus]);
  if (!available) return <View style={styles.notice}>
    <Text style={styles.title}>Cần bản FallGuard có LiveKit</Text>
    <Text style={styles.text}>Bản ứng dụng này chưa có module xem camera. Hãy cài Development Build hoặc bản phát hành mới có LiveKit. Expo Go không hỗ trợ tính năng này.</Text>
    <Text style={styles.text}>Bạn vẫn có thể sử dụng các mục khác. Camera sẽ hoạt động sau khi cài đúng bản ứng dụng và kết nối backend.</Text>
  </View>;
  return <Suspense fallback={<View style={styles.notice}><ActivityIndicator color="#FFFFFF" /><Text style={styles.text}>Đang tải trình xem camera…</Text></View>}>
    <NativeViewer {...props} />
  </Suspense>;
}
const styles = StyleSheet.create({
  notice: { aspectRatio: 4 / 3, backgroundColor: '#081B15', borderRadius: 18, padding: 24, justifyContent: 'center', gap: 14 },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  text: { color: '#D7E9E0', fontSize: 14, lineHeight: 21, textAlign: 'center' },
});
