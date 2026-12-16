import { router } from 'expo-router';
import { AccountScreen } from '../../screens/AccountScreen';
export default function AccountRoute() {
  return <AccountScreen onNavigateToConnectDevice={() => router.push('/connect-device')} onLogout={() => {}} />;
}
