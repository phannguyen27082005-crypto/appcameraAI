import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { AppNotification } from '../types';
import { dateGroup, formatEventTime } from '../utils/eventDates';
import { FcmTokenCard } from '../components/FcmTokenCard';

export const NotificationsScreen: React.FC = () => {
  const {
    notifications,
    unreadNotificationsCount,
    markAllNotificationsAsRead,
    markNotificationAsRead,
  } = useApp();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const filteredList = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    return true;
  });

  const todayList = filteredList.filter((n) => dateGroup(n.rawDate) === 'Hôm nay');
  const yesterdayList = filteredList.filter((n) => dateGroup(n.rawDate) === 'Hôm qua');
  const pastList = filteredList.filter((n) => dateGroup(n.rawDate) === 'Trước đó');

  const handleNotificationPress = (item: AppNotification) => {
    markNotificationAsRead(item.id);
    Alert.alert(
      item.title,
      `${item.description}\n\nThời gian: ${formatEventTime(item.rawDate, item.timestamp)}`,
      [{ text: 'Đã hiểu' }]
    );
  };

  const renderNotificationCard = (item: AppNotification) => {
    let iconName: any = 'videocam-outline';
    let iconColor = colors.primary;
    let bgColor = colors.primarySurface;

    if (item.type === 'fall_alert') {
      iconName = 'warning';
      iconColor = colors.alertRed;
      bgColor = colors.alertRedSurface;
    } else if (item.type === 'device') {
      iconName = 'wifi-outline';
      iconColor = colors.primary;
      bgColor = colors.primarySurface;
    } else if (item.type === 'system') {
      iconName = 'sparkles';
      iconColor = colors.warningOrange;
      bgColor = colors.warningSurface;
    }

    return (
      <TouchableOpacity
        key={item.id}
        style={[
          styles.notificationCard,
          !item.isRead && styles.notificationCardUnread,
        ]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.75}
      >
        <View style={[styles.iconCircle, { backgroundColor: bgColor }]}>
          <Ionicons name={iconName} size={20} color={iconColor} />
        </View>
        <View style={styles.notificationBody}>
          <View style={styles.cardTitleRow}>
            <Text
              style={[
                styles.notificationTitle,
                !item.isRead && styles.notificationTitleBold,
              ]}
            >
              {item.title}
            </Text>
            {!item.isRead && <View style={styles.unreadDot} />}
          </View>
          <Text style={styles.notificationDesc}>{item.description}</Text>
          <Text style={styles.notificationTime}>{formatEventTime(item.rawDate, item.timestamp)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Thông báo</Text>
          <Text style={styles.headerSubtitle}>Luôn cập nhật tình trạng người thân</Text>
        </View>

        <TouchableOpacity
          style={styles.headerIconBtn}
          onPress={markAllNotificationsAsRead}
          accessibilityLabel="Đánh dấu tất cả đã đọc"
          disabled={unreadNotificationsCount === 0}
          activeOpacity={0.7}
        >
          <Ionicons name="checkmark-done-outline" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {__DEV__ && <FcmTokenCard />}
        {/* Filter Pills */}
        <View style={styles.filterPillsRow}>
          <TouchableOpacity
            style={[styles.filterPill, filter === 'all' && styles.filterPillActive]}
            onPress={() => setFilter('all')}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.filterPillText,
                filter === 'all' && styles.filterPillTextActive,
              ]}
            >
              Tất cả
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterPill, filter === 'unread' && styles.filterPillActive]}
            onPress={() => setFilter('unread')}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.filterPillText,
                filter === 'unread' && styles.filterPillTextActive,
              ]}
            >
              Chưa đọc {unreadNotificationsCount > 0 ? `(${unreadNotificationsCount})` : ''}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Group: Hôm nay */}
        {todayList.length > 0 && (
          <>
            <View style={styles.groupHeaderRow}>
              <Text style={styles.groupHeaderTitle}>Hôm nay</Text>
              {unreadNotificationsCount > 0 && (
                <TouchableOpacity onPress={markAllNotificationsAsRead} activeOpacity={0.7}>
                  <Text style={styles.markReadLink}>Đánh dấu đã đọc</Text>
                </TouchableOpacity>
              )}
            </View>
            {todayList.map(renderNotificationCard)}
          </>
        )}

        {/* Group: Hôm qua */}
        {yesterdayList.length > 0 && (
          <>
            <View style={[styles.groupHeaderRow, { marginTop: 18 }]}>
              <Text style={styles.groupHeaderTitle}>Hôm qua</Text>
            </View>
            {yesterdayList.map(renderNotificationCard)}
          </>
        )}

        {/* Group: Trước đó */}
        {pastList.length > 0 && (
          <>
            <View style={[styles.groupHeaderRow, { marginTop: 18 }]}>
              <Text style={styles.groupHeaderTitle}>Trước đó</Text>
            </View>
            {pastList.map(renderNotificationCard)}
          </>
        )}

        {/* Empty state when no notifications */}
        {todayList.length === 0 && yesterdayList.length === 0 && pastList.length === 0 && (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: 32 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Ionicons name="notifications-off-outline" size={32} color={colors.primary} />
            </View>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 6, textAlign: 'center' }}>
              Không có thông báo nào
            </Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18 }}>
              Các cảnh báo té ngã và thông báo hệ thống mới nhất sẽ xuất hiện tại đây.
            </Text>
          </View>
        )}

        {/* Bottom Tip Banner */}
        <View style={styles.priorityBanner}>
          <Ionicons name="shield-checkmark" size={16} color={colors.primary} />
          <Text style={styles.priorityBannerText}>
            Cảnh báo quan trọng luôn được ưu tiên
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  filterPillsRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  filterPill: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginRight: 8,
  },
  filterPillActive: {
    backgroundColor: colors.primarySurface,
    borderColor: colors.primary,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  filterPillTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  groupHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  markReadLink: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  notificationCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  notificationCardUnread: {
    backgroundColor: '#FAFCFA',
    borderColor: '#C6DDD0',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  notificationBody: {
    flex: 1,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  notificationTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  notificationTitleBold: {
    fontWeight: '800',
    color: colors.primary,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.alertRed,
  },
  notificationDesc: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 6,
  },
  notificationTime: {
    fontSize: 11,
    color: colors.textMuted,
  },
  priorityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySurface,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    marginTop: 18,
  },
  priorityBannerText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    marginLeft: 6,
  },
});
