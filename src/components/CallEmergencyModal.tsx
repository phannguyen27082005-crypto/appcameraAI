import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { EmergencyContact } from '../types';

export const CallEmergencyModal: React.FC = () => {
  const { user, showCallModal, setShowCallModal, callContact } = useApp();

  if (!showCallModal) return null;

  return (
    <Modal
      visible={showCallModal}
      transparent={true}
      animationType="slide"
      onRequestClose={() => setShowCallModal(false)}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={() => setShowCallModal(false)}
      >
        <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleGroup}>
              <View style={styles.phoneIconCircle}>
                <Ionicons name="call" size={20} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Gọi người thân khẩn cấp</Text>
                <Text style={styles.headerSubtitle}>Chọn người bạn muốn liên hệ ngay</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => setShowCallModal(false)}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Contact List */}
          <ScrollView style={styles.contactList} showsVerticalScrollIndicator={false}>
            {(user?.emergencyContacts || []).length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                <Ionicons name="people-outline" size={36} color={colors.textMuted} />
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 8 }}>
                  Chưa có số người thân nào được lưu
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 4 }}>
                  Vui lòng thêm số điện thoại trong mục Tài khoản
                </Text>
              </View>
            ) : (
              (user?.emergencyContacts || []).map((contact: EmergencyContact) => (
                <TouchableOpacity
                  key={contact.id}
                  style={[
                    styles.contactCard,
                    contact.isPrimary && styles.contactCardPrimary,
                  ]}
                  onPress={() => callContact(contact)}
                  activeOpacity={0.8}
                >
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>
                      {contact.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.contactInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.contactName}>{contact.name}</Text>
                      {contact.isPrimary && (
                        <View style={styles.primaryBadge}>
                          <Ionicons name="star" size={10} color="#E27D23" />
                          <Text style={styles.primaryBadgeText}>Ưu tiên</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.contactRelation}>{contact.relationship}</Text>
                    <Text style={styles.contactPhone}>{contact.phone}</Text>
                  </View>

                  <View style={styles.callActionBtn}>
                    <Ionicons name="call" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />
                    <Text style={styles.callActionText}>Gọi ngay</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}

            {/* Quick Emergency 115 */}
            <TouchableOpacity
              style={styles.medical115Btn}
              onPress={() =>
                callContact({
                  id: 'c115',
                  name: 'Cấp cứu Y tế 115',
                  relationship: 'Y tế khẩn cấp',
                  phone: '115',
                  isPrimary: false,
                })
              }
              activeOpacity={0.8}
            >
              <View style={styles.medical115Icon}>
                <Ionicons name="medkit" size={18} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.medical115Title}>Gọi Cấp cứu 115</Text>
                <Text style={styles.medical115Sub}>Đường dây nóng cấp cứu y tế quốc gia</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.alertRed} />
            </TouchableOpacity>
          </ScrollView>

          {/* Cancel button */}
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => setShowCallModal(false)}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelBtnText}>Đóng</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '80%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  phoneIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  contactList: {
    marginBottom: 12,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7FAF8',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  contactCardPrimary: {
    backgroundColor: '#FFFFFF',
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
  },
  contactInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  contactName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginRight: 6,
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF6ED',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  primaryBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#E27D23',
    marginLeft: 3,
  },
  contactRelation: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  contactPhone: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.primary,
  },
  callActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.successGreen,
    marginLeft: 8,
  },
  callActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  medical115Btn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.alertRedSurface,
    borderRadius: 16,
    padding: 14,
    marginTop: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.alertRedBorder,
  },
  medical115Icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.alertRed,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  medical115Title: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.alertRed,
  },
  medical115Sub: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  cancelBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#F0F4F2',
    alignItems: 'center',
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});

