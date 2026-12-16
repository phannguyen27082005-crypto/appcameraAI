import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { HomeScreen } from '../../screens/HomeScreen';
export default function HomeRoute() {
  const [isFocused, setIsFocused] = useState(false);
  useFocusEffect(useCallback(() => { setIsFocused(true); return () => setIsFocused(false); }, []));
  return <HomeScreen isFocused={isFocused} />;
}
