import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Alert,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { EmergencyContact } from '../types';

interface EmergencyContactsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const EmergencyContactsModal: React.FC<EmergencyContactsModalProps> = ({
  visible,
  onClose,
}) => {
  const {
    user,
    addEmergencyContact,
    deleteEmergencyContact,
    setPrimaryEmergencyContact,
    callContact,
  } = useApp();

  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('Con gái');
  const [phone, setPhone] = useState('');
  const [isPrimary, setIsPrimary] = useState(false);

  const relationships = ['Con gái', 'Con trai', 'Cháu', 'Vợ / Chồng', 'Bác sĩ', 'Hàng xóm', 'Người chăm sóc'];

  const handleSaveContact = () => {
    if (!name.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập họ và tên người liên hệ.');
      return;
    }
    if (!phone.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập số điện thoại.');
      return;
    }

    addEmergencyContact(name, relationship, phone, isPrimary);
    Alert.alert('Thành công', `Đã thêm ${name} (${phone}) vào danh bạ người liên hệ khẩn cấp.`);

    // Reset form
    setName('');
    setPhone('');
    setIsPrimary(false);
    setShowAddForm(false);
  };

  const confirmDelete = (contact: EmergencyContact) => {
    Alert.alert(
      'Xóa người liên hệ',
      `Bạn có chắc chắn muốn xóa "${contact.name} (${contact.phone})" khỏi danh bạ khẩn cấp?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => deleteEmergencyContact(contact.id),
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.titleGroup}>
              <View style={styles.headerIconCircle}>
                <Ionicons name="call" size={20} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.headerTitle}>Người liên hệ khẩn cấp</Text>
                <Text style={styles.headerSubtitle}>
                  {user?.emergencyContacts?.length || 0} số điện thoại đã thiết lập
                </Text>
              </View>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
            {/* Contact list */}
            {(user?.emergencyContacts || []).length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                <Ionicons name="call-outline" size={40} color={colors.textMuted} />
                <Text style={{ fontSize: 14, color: colors.textSecondary, marginTop: 8 }}>
                  Chưa có số liên hệ khẩn cấp nào
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 4 }}>
                  Hãy thêm người thân bên dưới để gọi khẩn cấp khi cần
                </Text>
              </View>
            ) : (
              (user?.emergencyContacts || []).map((contact) => (
              <View
                key={contact.id}
                style={[
                  styles.contactCard,
                  contact.isPrimary && styles.contactCardPrimary,
                ]}
              >
                <View style={styles.contactMain}>
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>
                      {contact.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.contactDetails}>
                    <View style={styles.nameBadgeRow}>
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
                </View>

                {/* Action buttons */}
                <View style={styles.actionRow}>
                  {!contact.isPrimary && (
                    <TouchableOpacity
                      style={styles.setPrimaryBtn}
                      onPress={() => setPrimaryEmergencyContact(contact.id)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="star-outline" size={14} color="#E27D23" />
                      <Text style={styles.setPrimaryText}>Đặt ưu tiên</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.callSmallBtn}
                    onPress={() => callContact(contact)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="call" size={14} color="#FFFFFF" />
                    <Text style={styles.callSmallText}>Gọi</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => confirmDelete(contact)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.alertRed} />
                  </TouchableOpacity>
                </View>
              </View>
            )))}

            {/* Form Thêm người liên hệ mới */}
            {showAddForm ? (
              <View style={styles.addFormCard}>
                <View style={styles.addFormHeader}>
                  <Text style={styles.addFormTitle}>Thêm người liên hệ mới</Text>
                  <TouchableOpacity onPress={() => setShowAddForm(false)}>
                    <Text style={styles.cancelAddLink}>Hủy</Text>
                  </TouchableOpacity>
                </View>

                {/* Họ và tên */}
                <Text style={styles.formLabel}>Họ và tên</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="Ví dụ: Nguyễn Thị Mai"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={name}
                  onChangeText={setName}
                />

                {/* Mối quan hệ */}
                <Text style={styles.formLabel}>Mối quan hệ</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsScroll}>
                  {relationships.map((rel) => (
                    <TouchableOpacity
                      key={rel}
                      style={[
                        styles.relPill,
                        relationship === rel && styles.relPillActive,
                      ]}
                      onPress={() => setRelationship(rel)}
                    >
                      <Text
                        style={[
                          styles.relPillText,
                          relationship === rel && styles.relPillTextActive,
                        ]}
                      >
                        {rel}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                {/* Số điện thoại */}
                <Text style={styles.formLabel}>Số điện thoại</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="Ví dụ: 0987 654 321"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />

                {/* Toggle ưu tiên */}
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Đặt làm liên hệ ưu tiên gọi đầu tiên</Text>
                  <Switch
                    value={isPrimary}
                    onValueChange={setIsPrimary}
                    trackColor={{ false: '#D8E2DC', true: colors.primary }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                {/* Button Lưu */}
                <TouchableOpacity
                  style={styles.saveContactBtn}
                  onPress={handleSaveContact}
                  activeOpacity={0.85}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                  <Text style={styles.saveContactText}>Lưu người liên hệ</Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* Button mở Form Thêm */
              <TouchableOpacity
                style={styles.openAddBtn}
                onPress={() => setShowAddForm(true)}
                activeOpacity={0.8}
              >
                <Ionicons name="add-circle" size={20} color={colors.primary} />
                <Text style={styles.openAddText}>Thêm số điện thoại người liên hệ mới</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          {/* Close button */}
          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.doneBtnText}>Hoàn tất</Text>
          </TouchableOpacity>
        </View>
      </View>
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
    maxHeight: '85%',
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
  headerIconCircle: {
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
  scrollArea: {
    marginBottom: 14,
  },
  contactCard: {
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
  contactMain: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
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
  contactDetails: {
    flex: 1,
  },
  nameBadgeRow: {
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
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#EBF0ED',
    paddingTop: 8,
  },
  setPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#FEF6ED',
    borderRadius: 8,
    marginRight: 8,
  },
  setPrimaryText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E27D23',
    marginLeft: 3,
  },
  callSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.successGreen,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginRight: 8,
  },
  callSmallText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    marginLeft: 4,
  },
  deleteBtn: {
    padding: 6,
    backgroundColor: '#FFF0EE',
    borderRadius: 10,
  },
  openAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySurface,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    marginBottom: 12,
  },
  openAddText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginLeft: 6,
  },
  addFormCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.primary,
    padding: 16,
    marginBottom: 14,
  },
  addFormHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  addFormTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.primary,
  },
  cancelAddLink: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.alertRed,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  formInput: {
    backgroundColor: '#F7FAF8',
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: colors.textPrimary,
    marginBottom: 10,
  },
  pillsScroll: {
    marginBottom: 10,
  },
  relPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#F0F4F2',
    marginRight: 6,
  },
  relPillActive: {
    backgroundColor: colors.primary,
  },
  relPillText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  relPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 8,
  },
  switchLabel: {
    flex: 1,
    fontSize: 12,
    color: colors.textSecondary,
    marginRight: 8,
  },
  saveContactBtn: {
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 6,
  },
  saveContactText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  doneBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  doneBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

