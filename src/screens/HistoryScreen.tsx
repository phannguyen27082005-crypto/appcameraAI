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
import { AlertEvent } from '../types';
import { dateGroup, formatEventTime, withinDays } from '../utils/eventDates';

export const HistoryScreen: React.FC = () => {
  const { events, verifyEvent } = useApp();
  const [activeFilter, setActiveFilter] = useState<'all' | 'fall' | 'system'>('all');
  const [days, setDays] = useState<number | null>(7);
  const selectedDateRange = days === null ? 'Tất cả thời gian' : days === 1 ? 'Hôm nay' : `${days} ngày gần nhất`;
  const periodEvents = events.filter(event => withinDays(event.rawDate, days));

  const filterTabs: { key: 'all' | 'fall' | 'system'; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'fall', label: 'Té ngã' },
    { key: 'system', label: 'Hệ thống' },
  ];

  const filteredEvents = periodEvents.filter((e) => {
    if (activeFilter === 'fall') return e.type === 'fall' || e.type === 'suspect_fall';
    if (activeFilter === 'system') return e.type === 'system' || e.type === 'recovery';
    return true;
  });

  const totalSuspectFalls = periodEvents.filter(
    (e) => e.type === 'fall' || e.type === 'suspect_fall'
  ).length;
  const pendingCount = periodEvents.filter((e) => e.status === 'pending').length;

  const todayEvents = filteredEvents.filter((e) => dateGroup(e.rawDate) === 'Hôm nay');
  const pastEvents = filteredEvents.filter((e) => dateGroup(e.rawDate) !== 'Hôm nay');

  const handleEventPress = (event: AlertEvent) => {
    Alert.alert(
      `Sự kiện: ${event.title}`,
      `Vị trí: ${event.room}\nThời gian: ${formatEventTime(event.rawDate, event.timestamp)}\nĐộ tin cậy AI: ${event.confidencePercent}%\nTrạng thái hiện tại: ${event.statusLabel}`,
      [
        {
          text: 'Đóng',
          style: 'cancel',
        },
        {
          text: 'Xác nhận an toàn',
          onPress: () => verifyEvent(event.id, true),
        },
        {
          text: 'Báo động nhầm',
          onPress: () => verifyEvent(event.id, false),
        },
      ]
    );
  };

  const renderEventItem = (event: AlertEvent) => {
    const isPending = event.status === 'pending';
    const isFalseAlarm = event.status === 'false_alarm';

    return (
      <TouchableOpacity
        key={event.id}
        style={[styles.eventCard, isPending && styles.eventCardPending]}
        onPress={() => handleEventPress(event)}
        activeOpacity={0.75}
      >
        <View
          style={[
            styles.eventIconBox,
            isPending && { backgroundColor: '#FFE3DF' },
          ]}
        >
          <Ionicons
            name={event.type === 'system' ? 'information-circle' : 'warning'}
            size={20}
            color={event.type === 'system' ? colors.primary : colors.alertRed}
          />
        </View>
        <View style={styles.eventInfo}>
          <Text style={styles.eventTitle}>{event.title}</Text>
          <Text style={styles.eventSubtitle}>
            {formatEventTime(event.rawDate, event.timestamp)} · {event.room}
          </Text>
          <View
            style={[
              styles.badgeSuccess,
              isFalseAlarm && styles.badgeNeutral,
              isPending && styles.badgePending,
            ]}
          >
            <Text
              style={[
                styles.badgeSuccessText,
                isFalseAlarm && styles.badgeNeutralText,
                isPending && styles.badgePendingText,
              ]}
            >
              {event.statusLabel}
            </Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerEyebrow}>NHẬT KÝ AN TOÀN</Text>
          <Text style={styles.headerTitle}>Lịch sử</Text>
          <Text style={styles.headerSubtitle}>Xem lại các sự kiện đã được ghi nhận</Text>
        </View>

        <TouchableOpacity
          style={styles.filterBtn}
          onPress={() =>
            Alert.alert(
              'Bộ lọc sự kiện',
              `Tổng sự kiện: ${periodEvents.length}\nChưa xử lý: ${pendingCount}\nĐã xác nhận: ${
                periodEvents.length - pendingCount
              }`
            )
          }
          activeOpacity={0.7}
        >
          <Ionicons name="filter-outline" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Filter Pills */}
        <View style={styles.filterPillsRow}>
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.filterPill, isActive && styles.filterPillActive]}
                onPress={() => setActiveFilter(tab.key)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    isActive && styles.filterPillTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Date Range Selector */}
        <TouchableOpacity
          style={styles.dateSelector}
          onPress={() =>
            Alert.alert(
              'Chọn khoảng thời gian',
              'Lọc sự kiện theo ngày ghi nhận',
              [{ text: 'Hôm nay', onPress: () => setDays(1) }, { text: '7 ngày gần nhất', onPress: () => setDays(7) }, { text: 'Tất cả thời gian', onPress: () => setDays(null) }]
            )
          }
          activeOpacity={0.7}
        >
          <Ionicons name="calendar-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.dateSelectorText}>{selectedDateRange}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
        </TouchableOpacity>

        {/* Metric Cards Row */}
        <View style={styles.metricsRow}>
          <View style={[styles.metricCard, styles.metricCardLeft]}>
            <Text style={[styles.metricNumber, { color: colors.alertRed }]}>
              {totalSuspectFalls}
            </Text>
            <Text style={styles.metricLabel}>Sự kiện nghi té ngã</Text>
          </View>
          <View style={[styles.metricCard, styles.metricCardRight]}>
            <Text
              style={[
                styles.metricNumber,
                { color: pendingCount > 0 ? colors.alertRed : colors.successGreen },
              ]}
            >
              {pendingCount}
            </Text>
            <Text style={styles.metricLabel}>Chưa xử lý</Text>
          </View>
        </View>

        {/* Timeline Events: Hôm nay */}
        {todayEvents.length > 0 && (
          <>
            <View style={styles.groupHeaderRow}>
              <Text style={styles.groupHeaderTitle}>Hôm nay</Text>
            </View>
            {todayEvents.map(renderEventItem)}
          </>
        )}

        {/* Timeline Events: Trước đó */}
        {pastEvents.length > 0 && (
          <>
            <View style={[styles.groupHeaderRow, { marginTop: 18 }]}>
              <Text style={styles.groupHeaderTitle}>Trước đó</Text>
            </View>
            {pastEvents.map(renderEventItem)}
          </>
        )}

        {/* Empty state when no events */}
        {todayEvents.length === 0 && pastEvents.length === 0 && (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: 32 }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Ionicons name="shield-checkmark-outline" size={32} color={colors.primary} />
            </View>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 6, textAlign: 'center' }}>
              Chưa có sự kiện nào
            </Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18 }}>
              Hệ thống AI sẽ tự động ghi lại lịch sử và cảnh báo ngay khi phát hiện té ngã từ camera.
            </Text>
          </View>
        )}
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
  filterBtn: {
    width: 42,
    height: 42,
    borderRadius: 15,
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
    marginBottom: 14,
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
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  dateSelectorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginLeft: 10,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 17,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  metricCardLeft: {
    marginRight: 8,
  },
  metricCardRight: {
    marginLeft: 8,
  },
  metricNumber: {
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 4,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  groupHeaderRow: {
    marginBottom: 10,
  },
  groupHeaderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 10,
  },
  eventCardPending: {
    backgroundColor: colors.alertRedSurface,
    borderColor: colors.alertRedBorder,
  },
  eventIconBox: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.alertRedSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  eventInfo: {
    flex: 1,
  },
  eventTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  eventSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 6,
  },
  badgeSuccess: {
    alignSelf: 'flex-start',
    backgroundColor: colors.successSurface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeSuccessText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.successGreen,
  },
  badgeNeutral: {
    alignSelf: 'flex-start',
    backgroundColor: '#F0F3F1',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeNeutralText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  badgePending: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFE3DF',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgePendingText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.alertRed,
  },
});
