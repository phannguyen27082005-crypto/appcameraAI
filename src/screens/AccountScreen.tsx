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
import { router } from 'expo-router';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { EmergencyContactsModal } from '../components/EmergencyContactsModal';
import { EditProfileModal } from '../components/EditProfileModal';
import { CameraAccessPanel } from '../components/CameraAccessPanel';

interface AccountScreenProps {
  onNavigateToConnectDevice: () => void;
  onLogout: () => void;
}

export const AccountScreen: React.FC<AccountScreenProps> = ({
  onLogout,
}) => {
  const { user, logoutUser } = useApp();
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showContactsModal, setShowContactsModal] = useState(false);

  const confirmLogout = () => {
    Alert.alert(
      'Đăng xuất',
      `Bạn có chắc chắn muốn đăng xuất khỏi tài khoản "${user?.name || 'người dùng'}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: async () => {
            try {
              await logoutUser();
              onLogout();
            } catch {
              Alert.alert('Chưa đăng xuất được', 'Vui lòng thử lại.');
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerEyebrow}>CÀI ĐẶT CÁ NHÂN</Text>
        <Text style={styles.headerTitle}>Tài khoản</Text>
        <Text style={styles.headerSubtitle}>Thông tin cá nhân, liên hệ và quyền truy cập</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* User Profile Card */}
        <Text style={styles.sectionHeader}>THÔNG TIN CÁ NHÂN</Text>
        <View style={styles.profileCard}>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{user?.name || 'Chưa cập nhật tên'}</Text>
            <Text style={styles.profileEmail}>{user?.email || 'Chưa có email'}</Text>
            <Text style={styles.profilePhone}>
              {user.phone ? `Số điện thoại: ${user.phone}` : 'Chưa thêm số điện thoại'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.editProfileBtn}
            onPress={() => setShowEditProfile(true)}
            accessibilityLabel="Chỉnh sửa thông tin cá nhân"
            accessibilityRole="button"
            activeOpacity={0.8}
          >
            <Ionicons name="pencil" size={16} color="#FFFFFF" />
            <Text style={styles.editProfileText}>Sửa</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>LIÊN HỆ KHẨN CẤP</Text>
        <View style={styles.menuGroup}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => setShowContactsModal(true)}
            accessibilityRole="button"
            activeOpacity={0.7}
          >
            <View style={[styles.menuIconCircle, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name="call-outline" size={19} color={colors.primary} />
            </View>
            <View style={styles.menuTextGroup}>
              <Text style={styles.menuTitle}>Người liên hệ khẩn cấp</Text>
              <Text style={styles.menuSubtitle}>
                {user?.emergencyContacts?.length || 0} số điện thoại đã thiết lập
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionHeader}>QUYỀN TRUY CẬP CAMERA</Text>
        <View style={styles.menuGroup}>
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => router.push('/camera-server')}
            accessibilityRole="button"
            activeOpacity={0.7}
          >
            <View style={[styles.menuIconCircle, { backgroundColor: colors.primarySurface }]}>
              <Ionicons name="server-outline" size={19} color={colors.primary} />
            </View>
            <View style={styles.menuTextGroup}>
              <Text style={styles.menuTitle}>Địa chỉ máy chủ Camera</Text>
              <Text style={styles.menuSubtitle}>Cập nhật URL backend LiveKit khi đổi tunnel/domain</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
        <CameraAccessPanel onChanged={() => {}} />

        {/* Logout Button */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={confirmLogout}
          activeOpacity={0.75}
        >
          <Ionicons
            name="log-out-outline"
            size={18}
            color={colors.alertRed}
            style={styles.logoutIcon}
          />
          <Text style={styles.logoutText}>Đăng xuất</Text>
        </TouchableOpacity>

        {/* App Version Footer */}
        <Text style={styles.versionText}>FallGuard · Phiên bản 1.0.0</Text>
      </ScrollView>

      {showEditProfile && <EditProfileModal onClose={() => setShowEditProfile(false)} />}

      {/* Modal Quản lý Người liên hệ khẩn cấp (Thêm & Xóa số điện thoại) */}
      <EmergencyContactsModal
        visible={showContactsModal}
        onClose={() => setShowContactsModal(false)}
      />

      {/* Modal Chỉnh sửa / Cấu hình thiết bị camera đã lưu */}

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
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  profileCard: {
    backgroundColor: colors.primaryDark,
    borderRadius: 22,
    padding: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  profileEmail: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 13,
  },
  profilePhone: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13,
    marginTop: 3,
  },
  editProfileBtn: {
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  editProfileText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sectionHeader: {
    fontSize: 9,
    fontWeight: '900',
    color: colors.textMuted,
    letterSpacing: 1.1,
    marginBottom: 10,
    marginLeft: 4,
  },
  menuGroup: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 20,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  menuIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuTextGroup: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  menuSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySurface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D4E2F7',
  },
  editPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FBD8D3',
    borderRadius: 16,
    paddingVertical: 13,
    marginBottom: 16,
  },
  logoutIcon: {
    marginRight: 6,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.alertRed,
  },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 8,
  },
});
