import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { colors } from '../../theme/colors';

export default function TabLayout() {
  const { unreadNotificationsCount } = useApp();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.tabBarInactiveText,
      tabBarStyle: {
        paddingTop: 7,
        backgroundColor: colors.tabBarBg,
        borderTopColor: colors.cardBorder,
        borderTopWidth: 1,
        elevation: 8,
      },
      tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
      tabBarItemStyle: { borderRadius: 14 },
      tabBarBadgeStyle: { backgroundColor: colors.alertRed, color: colors.white, fontSize: 9, fontWeight: '800' },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Camera', tabBarIcon: ({ focused, size }) => <Ionicons name="videocam-outline" color={focused ? colors.primary : colors.textMuted} size={size} /> }} />
      <Tabs.Screen name="history" options={{ title: 'Lịch sử', tabBarIcon: ({ focused, size }) => <Ionicons name="time-outline" color={focused ? colors.primary : colors.textMuted} size={size} /> }} />
      <Tabs.Screen name="notifications" options={{ title: 'Thông báo', tabBarBadge: unreadNotificationsCount ? Math.min(unreadNotificationsCount, 99) : undefined, tabBarIcon: ({ focused, size }) => <Ionicons name="notifications-outline" color={focused ? colors.primary : colors.textMuted} size={size} /> }} />
      <Tabs.Screen name="account" options={{ title: 'Tài khoản', tabBarIcon: ({ focused, size }) => <Ionicons name="person-outline" color={focused ? colors.primary : colors.textMuted} size={size} /> }} />
    </Tabs>
  );
}
