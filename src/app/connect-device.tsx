import { router } from 'expo-router';
import { ConnectDeviceScreen } from '../screens/ConnectDeviceScreen';
export default function ConnectRoute() {
  return <ConnectDeviceScreen onBack={() => router.canGoBack() ? router.back() : router.replace('/')} onConnectedSuccess={() => router.replace('/')} />;
}
