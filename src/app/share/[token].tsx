import { useLocalSearchParams } from 'expo-router';
import { ShareInviteScreen } from '../../screens/ShareInviteScreen';

export default function ShareInviteRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <ShareInviteScreen token={Array.isArray(token) ? token[0] : token || ''} />;
}
