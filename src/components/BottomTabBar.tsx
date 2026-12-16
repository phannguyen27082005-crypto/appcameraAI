import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';

export type TabType = 'camera' | 'history' | 'notifications' | 'account';

interface BottomTabBarProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  unreadCount?: number;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  currentTab,
  onSelectTab,
  unreadCount = 0,
}) => {
  const tabs: { key: TabType; label: string; icon: string; iconFamily: 'ionicons' | 'feather' | 'material' }[] = [
    { key: 'camera', label: 'Camera', icon: 'videocam-outline', iconFamily: 'ionicons' },
    { key: 'history', label: 'Lịch sử', icon: 'time-outline', iconFamily: 'ionicons' },
    { key: 'notifications', label: 'Thông báo', icon: 'notifications-outline', iconFamily: 'ionicons' },
    { key: 'account', label: 'Tài khoản', icon: 'person-outline', iconFamily: 'ionicons' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        {tabs.map((tab) => {
          const isActive = currentTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, isActive && styles.tabItemActive]}
              onPress={() => onSelectTab(tab.key)}
              activeOpacity={0.7}
            >
              <View style={[styles.iconWrapper, isActive && styles.iconWrapperActive]}>
                {tab.iconFamily === 'ionicons' && (
                  <Ionicons
                    name={
                      isActive
                        ? (tab.icon.replace('-outline', '') as any)
                        : (tab.icon as any)
                    }
                    size={22}
                    color={isActive ? colors.primary : colors.tabBarInactiveText}
                  />
                )}
                {tab.key === 'notifications' && unreadCount > 0 && !isActive && (
                  <View style={styles.badgeDot} />
                )}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  isActive ? styles.tabLabelActive : styles.tabLabelInactive,
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.tabBarBg,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 16,
    borderRadius: 24,
  },
  tabItemActive: {
    backgroundColor: colors.tabBarActiveBg,
  },
  iconWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapperActive: {},
  tabLabel: {
    fontSize: 12,
    marginTop: 3,
    fontWeight: '500',
  },
  tabLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  tabLabelInactive: {
    color: colors.tabBarInactiveText,
  },
  badgeDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.alertRed,
  },
});

