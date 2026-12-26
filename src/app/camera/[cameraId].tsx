import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { CameraDetailScreen } from '../../screens/CameraDetailScreen';

export default function CameraDetailRoute() {
  const { cameraId } = useLocalSearchParams<{ cameraId?: string }>();
  const [isFocused, setIsFocused] = useState(false);

  useFocusEffect(useCallback(() => {
    setIsFocused(true);
    return () => setIsFocused(false);
  }, []));

  return <CameraDetailScreen cameraId={cameraId} isFocused={isFocused} />;
}
