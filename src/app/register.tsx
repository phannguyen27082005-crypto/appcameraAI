import { router } from 'expo-router';
import { RegisterScreen } from '../screens/RegisterScreen';
export default function RegisterRoute() {
  return <RegisterScreen onRegisterSuccess={() => router.replace('/login')} onNavigateToLogin={() => router.replace('/login')} />;
}
