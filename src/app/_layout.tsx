import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../context/AppContext';
import { CallEmergencyModal } from '../components/CallEmergencyModal';
import { colors } from '../theme/colors';

function Navigation() {
  const { isAuthenticated } = useApp();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!isAuthenticated}>
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
        </Stack.Protected>
        <Stack.Protected guard={isAuthenticated}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="camera/[cameraId]" />
          <Stack.Screen name="connect-device" />
          <Stack.Screen name="camera-server" />
        </Stack.Protected>
        <Stack.Screen name="share/[token]" />
      </Stack>
      {isAuthenticated && <CallEmergencyModal />}
    </SafeAreaView>
  );
}

export default function RootLayout() {
  return <SafeAreaProvider><AppProvider><Navigation /></AppProvider></SafeAreaProvider>;
}
