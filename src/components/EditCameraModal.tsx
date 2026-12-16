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
  ActivityIndicator,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { CameraDevice } from '../types';
import { useApp } from '../context/AppContext';
import { wifiConnector } from '../utils/wifiConnector';

interface EditCameraModalProps {
  visible: boolean;
  camera: CameraDevice | null;
  onClose: () => void;
}

export const EditCameraModal: React.FC<EditCameraModalProps> = (props) =>
  props.visible && props.camera ? <EditCameraForm key={props.camera.id} {...props} /> : null;

const EditCameraForm: React.FC<EditCameraModalProps> = ({
  visible,
  camera,
  onClose,
}) => {
  const { updateCameraDevice, deleteCameraDevice } = useApp();

  const [cameraName, setCameraName] = useState(camera?.name || '');
  const [cameraId, setCameraId] = useState(camera?.id || '');
  const [selectedRoom, setSelectedRoom] = useState(camera?.room || 'Phòng khách');
  const [ipAddress, setIpAddress] = useState(camera?.ipAddress || '');
  const [tailscaleIp, setTailscaleIp] = useState(camera?.tailscaleIp || '');
  const [connectionMode, setConnectionMode] = useState<'lan' | 'tailscale'>(camera?.connectionMode === 'tailscale' ? 'tailscale' : 'lan');
  const [port, setPort] = useState(String(camera?.port || 5000));
  const [streamUrl, setStreamUrl] = useState(camera?.streamUrl || '');
  const [deviceModel, setDeviceModel] = useState(camera?.model || 'Raspberry Pi 5');
  const [wifiSsid, setWifiSsid] = useState(camera?.wifiSsid || '');
  const [wifiPassword, setWifiPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isOnline, setIsOnline] = useState(camera?.status === 'online');
  const [showTailscaleGuide, setShowTailscaleGuide] = useState(false);

  const [isPinging, setIsPinging] = useState(false);
  const [pingResult, setPingResult] = useState<{ status: 'success' | 'failed'; msg: string } | null>(null);

  const roomOptions = ['Phòng khách', 'Phòng ngủ', 'Nhà bếp', 'Cầu thang', 'Hành lang', 'Ban công'];
  const modelOptions = [
    'Raspberry Pi 5',
    'Raspberry Pi 4 Model B',
    'Raspberry Pi Zero 2W',
    'ESP32-CAM / IP Camera',
  ];


  const handlePingTest = async (type: 'lan' | 'tailscale' = 'lan') => {
    const rawTargetIp = type === 'tailscale' ? tailscaleIp.trim() : ipAddress.trim();
    const cleanIp = rawTargetIp
      .split(' ')[0]
      .replace(/^https?:\/\//i, '')
      .replace(/:\d+.*$/, '')
      .replace(/\/.*$/, '')
      .trim();
    const cleanPort = port.trim() || '5000';

    if (!cleanIp) {
      Alert.alert(
        type === 'tailscale' ? 'Chưa có IP Tailscale' : 'Chưa có IP LAN',
        type === 'tailscale'
          ? 'Vui lòng nhập IP Tailscale (ví dụ 100.x.y.z) để kiểm tra kết nối từ xa.'
          : 'Vui lòng nhập địa chỉ IP nội bộ để kiểm tra.'
      );
      return;
    }

    setIsPinging(true);
    setPingResult(null);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const targetUrl = `http://${cleanIp}:${cleanPort}`;
      const res = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
      }).catch((err) => ({ ok: false, err }));

      clearTimeout(timeoutId);

      if (res && 'ok' in res && res.ok) {
        setPingResult({
          status: 'success',
          msg: `✓ Đã kết nối thành công tới ${type === 'tailscale' ? 'Tailscale' : 'LAN'} (${cleanIp}:${cleanPort})!`,
        });
      } else {
        setPingResult({
          status: 'failed',
          msg:
            type === 'tailscale'
              ? `Chưa phản hồi từ ${cleanIp}:${cleanPort}. Hãy đảm bảo app Tailscale trên điện thoại đang BẬT và Pi đang chạy server.`
              : `Chưa phản hồi HTTP từ ${cleanIp}:${cleanPort}. Camera vẫn hoạt động tốt qua Firebase!`,
        });
      }
    } catch {
      setPingResult({
        status: 'failed',
        msg: `Không phản hồi từ ${cleanIp}:${cleanPort}.`,
      });
    } finally {
      setIsPinging(false);
    }
  };

  const handleSave = async () => {
    if (!camera) return;
    if (!cameraName.trim()) {
      Alert.alert('Thiếu thông tin', 'Tên camera không được để trống.');
      return;
    }
    if (!cameraId.trim()) {
      Alert.alert('Thiếu thông tin', 'Mã Camera (Camera ID) không được để trống.');
      return;
    }
    if (!ipAddress.trim() && !tailscaleIp.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập ít nhất một địa chỉ IP (LAN hoặc Tailscale).');
      return;
    }

    const cleanHost = ipAddress
      .split(' ')[0]
      .replace(/^https?:\/\//i, '')
      .replace(/:\d+.*$/, '')
      .replace(/\/.*$/, '')
      .trim();

    const cleanTailscale = tailscaleIp
      .split(' ')[0]
      .replace(/^https?:\/\//i, '')
      .replace(/:\d+.*$/, '')
      .replace(/\/.*$/, '')
      .trim();

    const cleanPort = parseInt(port.trim(), 10) || 5000;

    let finalStream = streamUrl.trim();
    if (!finalStream) {
      const activeHost = connectionMode === 'tailscale' && cleanTailscale ? cleanTailscale : cleanHost;
      finalStream = `http://${activeHost}:${cleanPort}/stream`;
    }

    if (!finalStream.startsWith('http://') && !finalStream.startsWith('https://')) {
      finalStream = `http://${finalStream}`;
    }

    const updatedCamera: CameraDevice = {
      ...camera,
      id: cameraId.trim().split(' ')[0],
      name: cameraName.trim(),
      room: selectedRoom,
      model: deviceModel,
      ipAddress: cleanHost,
      tailscaleIp: cleanTailscale,
      connectionMode: connectionMode,
      port: cleanPort,
      streamUrl: finalStream,
      wifiSsid: wifiSsid.trim(),
      status: isOnline ? 'online' : 'offline',
      lastActive: 'Vừa xong',
    };

    try {
      await updateCameraDevice(camera.id, updatedCamera);

      if (wifiSsid.trim().length > 0 && wifiPassword.trim().length > 0) {
        Alert.alert(
          'Đã cập nhật thiết bị! 🎉',
          `Đã lưu cấu hình mới cho "${updatedCamera.name}".\n\nBạn có muốn mở Cài đặt Wi-Fi để chuyển điện thoại sang mạng "${wifiSsid.trim()}" không?\n(Mật khẩu đã được copy vào bộ nhớ tạm).`,
          [
            { text: 'Xong', onPress: onClose },
            {
              text: 'Đổi Wi-Fi ngay',
              onPress: async () => {
                await wifiConnector.openPhoneWifiSettings({ ssid: wifiSsid, password: wifiPassword });
                onClose();
              },
            },
          ]
        );
      } else {
        Alert.alert('Thành công', `Đã cập nhật thông tin thiết bị "${updatedCamera.name}"!`);
        onClose();
      }
    } catch (e: any) {
      Alert.alert('Lỗi cập nhật', e.message || 'Không thể lưu thay đổi.');
    }
  };

  const handleDelete = () => {
    if (!camera) return;

    Alert.alert(
      'Xóa thiết bị',
      `Bạn có chắc chắn muốn xóa camera "${camera.name}" (${camera.id}) khỏi hệ thống giám sát không?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xác nhận xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCameraDevice(camera.id);
              Alert.alert('Đã xóa', `Đã gỡ bỏ thiết bị "${camera.name}" thành công.`);
              onClose();
            } catch (e: any) {
              Alert.alert('Lỗi', e.message || 'Không thể xóa camera.');
            }
          },
        },
      ]
    );
  };

  if (!camera) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={styles.headerTitleGroup}>
              <View style={styles.iconCircle}>
                <Ionicons name="hardware-chip" size={20} color={colors.primary} />
              </View>
              <View>
                <Text style={styles.headerTitle}>Chỉnh sửa thiết bị</Text>
                <Text style={styles.headerSubtitle}>Mã hiện tại: {camera.id}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Form Scroll */}
          <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
            {/* Tên camera */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Tên Camera</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="videocam-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                <TextInput
                  style={styles.input}
                  value={cameraName}
                  onChangeText={setCameraName}
                  placeholder="Ví dụ: Raspberry Pi 5 - Phòng khách"
                  placeholderTextColor={colors.inputPlaceholder}
                />
              </View>
            </View>

            {/* Mã Camera ID (Liên kết Python script) */}
            <View style={styles.fieldGroup}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Mã Camera (Camera ID)</Text>
                <TouchableOpacity onPress={() => setCameraId('CAM-01')}>
                  <Text style={styles.badgeHint}>Đặt lại CAM-01</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="key-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                <TextInput
                  style={styles.input}
                  value={cameraId}
                  onChangeText={setCameraId}
                  placeholder="CAM-01"
                  placeholderTextColor={colors.inputPlaceholder}
                  autoCapitalize="characters"
                />
              </View>
              <Text style={styles.hint}>
                Khớp với tham số camera_id trong hàm send_fall_alert(&quot;{cameraId ? (cameraId.length > 10 ? 'CAM-01' : cameraId) : 'CAM-01'}&quot;, ...)
              </Text>
            </View>

            {/* Loại thiết bị / Model */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Loại thiết bị</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsRow}>
                {modelOptions.map((model) => (
                  <TouchableOpacity
                    key={model}
                    style={[styles.pill, deviceModel === model && styles.pillActive]}
                    onPress={() => setDeviceModel(model)}
                  >
                    <Text style={[styles.pillText, deviceModel === model && styles.pillTextActive]}>
                      {model}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Vị trí / Phòng */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Vị trí đặt Camera</Text>
              <View style={styles.roomsRow}>
                {roomOptions.map((room) => (
                  <TouchableOpacity
                    key={room}
                    style={[styles.roomPill, selectedRoom === room && styles.roomPillActive]}
                    onPress={() => setSelectedRoom(room)}
                  >
                    <Text style={[styles.roomPillText, selectedRoom === room && styles.roomPillTextActive]}>
                      {room}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Chọn chế độ kết nối ưu tiên */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Chế độ kết nối đang dùng</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <TouchableOpacity
                  style={[styles.modeTabBtn, connectionMode === 'lan' && styles.modeTabBtnActive]}
                  onPress={() => {
                    setConnectionMode('lan');
                    const host = ipAddress.split(' ')[0].replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim();
                    if (host) {
                      setStreamUrl(`http://${host}:${port || '5000'}/stream`);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="wifi"
                    size={16}
                    color={connectionMode === 'lan' ? '#FFFFFF' : colors.primary}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.modeTabText, connectionMode === 'lan' && styles.modeTabTextActive]}>
                    Mạng nội bộ (LAN)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeTabBtn, connectionMode === 'tailscale' && styles.modeTabBtnActive]}
                  onPress={() => {
                    setConnectionMode('tailscale');
                    const host = tailscaleIp.split(' ')[0].replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim();
                    if (host) {
                      setStreamUrl(`http://${host}:${port || '5000'}/stream`);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name="globe"
                    size={16}
                    color={connectionMode === 'tailscale' ? '#FFFFFF' : colors.primary}
                    style={{ marginRight: 6 }}
                  />
                  <Text style={[styles.modeTabText, connectionMode === 'tailscale' && styles.modeTabTextActive]}>
                    Tailscale (4G / Từ xa)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Địa chỉ IP LAN & Port */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.fieldGroup, { flex: 2 }]}>
                <Text style={styles.label}>IP Mạng nội bộ (LAN)</Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="home-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                  <TextInput
                    style={styles.input}
                    value={ipAddress}
                    onChangeText={setIpAddress}
                    placeholder="172.20.10.3"
                    placeholderTextColor={colors.inputPlaceholder}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.label}>Port</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={[styles.input, { textAlign: 'center' }]}
                    value={port}
                    onChangeText={setPort}
                    placeholder="5000"
                    placeholderTextColor={colors.inputPlaceholder}
                    keyboardType="numeric"
                  />
                </View>
              </View>
            </View>

            {/* Địa chỉ IP Tailscale */}
            <View style={styles.fieldGroup}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>IP Tailscale (Xem từ xa qua 4G/5G)</Text>
                <TouchableOpacity onPress={() => setShowTailscaleGuide(!showTailscaleGuide)}>
                  <Text style={styles.badgeHint}>
                    {showTailscaleGuide ? 'Đóng hướng dẫn' : 'Cách lấy IP Tailscale'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="globe-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                <TextInput
                  style={styles.input}
                  value={tailscaleIp}
                  onChangeText={setTailscaleIp}
                  placeholder="Ví dụ: 100.x.y.z (không hardcode giả)"
                  placeholderTextColor={colors.inputPlaceholder}
                  autoCapitalize="none"
                />
              </View>
              <Text style={styles.hint}>
                IP do Tailscale cấp trên Raspberry Pi (Dạng: 100.x.y.z). Giúp xem camera khi ra ngoài mạng nhà.
              </Text>
            </View>

            {/* Hộp hướng dẫn Tailscale khi người dùng bấm */}
            {showTailscaleGuide && (
              <View style={styles.guideCard}>
                <Text style={styles.guideTitle}>📖 Hướng dẫn cấu hình Tailscale:</Text>
                <Text style={styles.guideStep}>
                  1. <Text style={{ fontWeight: '700' }}>Trên Raspberry Pi:</Text> Chạy lệnh:{'\n'}
                  <Text style={styles.codeText}>curl -fsSL https://tailscale.com/install.sh | sh</Text>{'\n'}
                  <Text style={styles.codeText}>sudo tailscale up</Text>{'\n'}
                  Sau đó gõ: <Text style={styles.codeText}>tailscale ip -4</Text> để copy IP dạng 100.x.y.z.
                </Text>
                <Text style={styles.guideStep}>
                  2. <Text style={{ fontWeight: '700' }}>Trên điện thoại:</Text> Tải app <Text style={{ fontWeight: '700' }}>Tailscale</Text> từ App Store / Google Play, đăng nhập cùng tài khoản với Pi và gạt nút <Text style={{ fontWeight: '700', color: colors.primary }}>Connected</Text>.
                </Text>
              </View>
            )}

            {/* Stream URL */}
            <View style={styles.fieldGroup}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>Luồng Stream URL</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    onPress={() => {
                      const host = connectionMode === 'tailscale' && tailscaleIp.trim()
                        ? tailscaleIp.split(' ')[0].replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim()
                        : ipAddress.split(' ')[0].replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim();
                      setStreamUrl(`http://${host || '172.20.10.3'}:${port || '5000'}/stream`);
                    }}
                  >
                    <Text style={styles.badgeHint}>+ Dùng /stream</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      const host = connectionMode === 'tailscale' && tailscaleIp.trim()
                        ? tailscaleIp.split(' ')[0].replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim()
                        : ipAddress.split(' ')[0].replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim();
                      setStreamUrl(`http://${host || '172.20.10.3'}:${port || '5000'}/video_feed`);
                    }}
                  >
                    <Text style={styles.badgeHint}>+ Dùng /video_feed</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="film-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                <TextInput
                  style={styles.input}
                  value={streamUrl}
                  onChangeText={setStreamUrl}
                  placeholder={`http://${ipAddress || '172.20.10.3'}:${port || '5000'}/stream`}
                  placeholderTextColor={colors.inputPlaceholder}
                  autoCapitalize="none"
                />
              </View>
              <Text style={styles.hint}>
                Hỗ trợ cả endpoint /stream và /video_feed phát từ Raspberry Pi.
              </Text>
            </View>

            {/* Mạng Wi-Fi */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Tên Wi-Fi (SSID)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="wifi-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                <TextInput
                  style={styles.input}
                  value={wifiSsid}
                  onChangeText={setWifiSsid}
                  placeholder="Ví dụ: GiaDinh_2.4G"
                  placeholderTextColor={colors.inputPlaceholder}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Mật khẩu Wi-Fi</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.icon} />
                <TextInput
                  style={styles.input}
                  value={wifiPassword}
                  onChangeText={setWifiPassword}
                  placeholder="Nhập mật khẩu Wi-Fi (nếu muốn đổi)"
                  placeholderTextColor={colors.inputPlaceholder}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={{ padding: 4 }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Nút Đổi Wi-Fi trên máy điện thoại */}
            <TouchableOpacity
              style={styles.openWifiBtn}
              onPress={() => wifiConnector.notifyWifiChangeFlow({ ssid: wifiSsid, password: wifiPassword })}
              activeOpacity={0.8}
            >
              <Ionicons name="settings-outline" size={16} color={colors.primary} style={{ marginRight: 6 }} />
              <Text style={styles.openWifiBtnText}>
                Đổi Wi-Fi trên điện thoại sang mạng này
              </Text>
            </TouchableOpacity>

            {/* Trạng thái hoạt động */}
            <View style={styles.switchRow}>
              <View>
                <Text style={styles.label}>Trạng thái kết nối</Text>
                <Text style={styles.hint}>
                  {isOnline ? 'Đang bật nhận diện và giám sát trực tuyến' : 'Đang tạm dừng giám sát'}
                </Text>
              </View>
              <Switch
                value={isOnline}
                onValueChange={setIsOnline}
                trackColor={{ false: '#D8E2DC', true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            {/* Nút Ping Test (Hỗ trợ kiểm tra riêng cả LAN và Tailscale) */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <TouchableOpacity
                style={[styles.pingBtn, { flex: 1, marginBottom: 0 }]}
                onPress={() => handlePingTest('lan')}
                disabled={isPinging}
                activeOpacity={0.8}
              >
                {isPinging ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="home-outline" size={15} color={colors.primary} style={{ marginRight: 5 }} />
                )}
                <Text style={styles.pingBtnText}>Test IP LAN</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.pingBtn, { flex: 1, marginBottom: 0 }]}
                onPress={() => handlePingTest('tailscale')}
                disabled={isPinging}
                activeOpacity={0.8}
              >
                {isPinging ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="globe-outline" size={15} color={colors.primary} style={{ marginRight: 5 }} />
                )}
                <Text style={styles.pingBtnText}>Test Tailscale</Text>
              </TouchableOpacity>
            </View>

            {/* Kết quả Ping */}
            {pingResult && (
              <View
                style={[
                  styles.pingResultBanner,
                  pingResult.status === 'success' ? styles.pingSuccess : styles.pingWarning,
                ]}
              >
                <Ionicons
                  name={pingResult.status === 'success' ? 'checkmark-circle' : 'information-circle'}
                  size={16}
                  color={pingResult.status === 'success' ? colors.successGreen : '#B45309'}
                  style={{ marginRight: 6 }}
                />
                <Text
                  style={[
                    styles.pingResultText,
                    pingResult.status === 'success' ? { color: colors.successGreen } : { color: '#92400E' },
                  ]}
                >
                  {pingResult.msg}
                </Text>
              </View>
            )}

            {/* Nút Lưu thay đổi */}
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.85}>
              <Ionicons name="save-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.saveBtnText}>Lưu thay đổi</Text>
            </TouchableOpacity>

            {/* Nút Xóa camera */}
            <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} activeOpacity={0.8}>
              <Ionicons name="trash-outline" size={17} color={colors.alertRed} style={{ marginRight: 6 }} />
              <Text style={styles.deleteBtnText}>Xóa thiết bị này</Text>
            </TouchableOpacity>
          </ScrollView>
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
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollArea: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  badgeHint: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '600',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  icon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
  hint: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 4,
    marginLeft: 2,
  },
  pillsRow: {
    flexDirection: 'row',
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginRight: 8,
  },
  pillActive: {
    backgroundColor: colors.primarySurface,
    borderColor: colors.primary,
  },
  pillText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  pillTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  roomsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  roomPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  roomPillText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  roomPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAF9',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 14,
  },
  openWifiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySurface,
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#D4E2F7',
    marginBottom: 14,
  },
  openWifiBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  pingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySurface,
    borderRadius: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#D4E2F7',
    marginBottom: 8,
  },
  pingBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  pingResultBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  pingSuccess: {
    backgroundColor: colors.successSurface,
  },
  pingWarning: {
    backgroundColor: '#FEF3C7',
  },
  pingResultText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  modeTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#F8FAF9',
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
  },
  modeTabBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  modeTabTextActive: {
    color: '#FFFFFF',
  },
  guideCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  guideTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 6,
  },
  guideStep: {
    fontSize: 12,
    color: '#15803D',
    lineHeight: 18,
    marginBottom: 6,
  },
  codeText: {
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    backgroundColor: '#DCFCE7',
    color: '#14532D',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontWeight: '700',
    fontSize: 11,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    marginBottom: 10,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFF1F0',
    borderWidth: 1,
    borderColor: '#FFCCC7',
    marginBottom: 20,
  },
  deleteBtnText: {
    color: colors.alertRed,
    fontSize: 13,
    fontWeight: '700',
  },
});

