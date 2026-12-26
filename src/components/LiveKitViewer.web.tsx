import { Text, View } from 'react-native';
export function LiveKitViewer(_props: { cameraId: string; isFocused?: boolean; activeAlertText?: string | null; onStatus: (status: 'connecting' | 'connected' | 'disconnected') => void }) {
  return <View><Text>Mở FallGuard bằng Development Build hoặc APK để xem camera LiveKit.</Text></View>;
}
