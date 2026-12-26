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

type NotificationIconName = React.ComponentProps<typeof Ionicons>['name'];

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
    let iconName: NotificationIconName = 'videocam-outline';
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
          <Text style={styles.headerEyebrow}>TRUNG TÂM AN TOÀN</Text>
          <Text style={styles.headerTitle}>Thông báo</Text>
          <Text style={styles.headerSubtitle}>Cập nhật mới nhất về gia đình bạn</Text>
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
        <View style={styles.summaryCard}>
          <View style={styles.summaryIcon}>
            <Ionicons name="notifications" size={20} color={colors.primary} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryTitle}>
              {unreadNotificationsCount > 0
                ? `${unreadNotificationsCount} thông báo chưa đọc`
                : 'Bạn đã cập nhật'}
            </Text>
            <Text style={styles.summarySubtitle}>Cảnh báo quan trọng sẽ hiển thị tại đây</Text>
          </View>
          <View style={styles.summaryCount}>
            <Text style={styles.summaryCountText}>{String(unreadNotificationsCount).padStart(2, '0')}</Text>
          </View>
        </View>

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

        <View style={styles.pushRegistration}>
          <Text style={styles.pushSectionLabel}>THÔNG BÁO TRÊN ĐIỆN THOẠI</Text>
          <FcmTokenCard />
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
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  headerEyebrow: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  headerTitle: {
    fontSize: 27,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.6,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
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
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: '#D4E7DC',
    marginBottom: 18,
  },
  summaryIcon: {
    width: 41,
    height: 41,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCopy: {
    flex: 1,
    marginLeft: 11,
  },
  summaryTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  summarySubtitle: {
    marginTop: 4,
    color: colors.textSecondary,
    fontSize: 10,
  },
  summaryCount: {
    minWidth: 34,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCountText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
  },
  filterPillsRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  filterPill: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginRight: 8,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  filterPillTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  groupHeaderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  markReadLink: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  notificationCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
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
    borderRadius: 13,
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
    flex: 1,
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
  pushRegistration: {
    marginTop: 21,
  },
  pushSectionLabel: {
    marginBottom: 9,
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
});
