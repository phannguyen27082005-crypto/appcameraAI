import { router } from 'expo-router';
import { LoginScreen } from '../screens/LoginScreen';
import { useApp } from '../context/AppContext';
export default function LoginRoute() {
  const { registeredEmailHint } = useApp();
  return <LoginScreen key={registeredEmailHint} onLoginSuccess={() => {}} onNavigateToRegister={() => router.push('/register')} />;
}
