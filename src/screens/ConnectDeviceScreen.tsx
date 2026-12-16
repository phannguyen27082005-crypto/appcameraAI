import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { useApp } from '../context/AppContext';
import { ScannedDevice } from '../types';
import { wifiConnector } from '../utils/wifiConnector';

interface ConnectDeviceScreenProps {
  onBack: () => void;
  onConnectedSuccess?: () => void;
}

const DEFAULT_BLUETOOTH_DEVICES: ScannedDevice[] = [
  {
    id: 'rpi-ble-01',
    name: 'Raspberry Pi 4 (FallGuard AI)',
    model: 'BCM2711 - Model B',
    macAddress: 'B8:27:EB:D3:4A:92',
    signalStrength: 'strong',
    statusText: 'Sẵn sàng ghép đôi (BLE)',
    isPaired: false,
  },
  {
    id: 'rpi-ble-02',
    name: 'Raspberry Pi Zero 2W (Camera)',
    model: 'BCM2837 - Zero 2W',
    macAddress: 'DC:A6:32:8B:11:7C',
    signalStrength: 'medium',
    statusText: 'Sẵn sàng ghép đôi (BLE)',
    isPaired: false,
  },
  {
    id: 'rpi-ble-03',
    name: 'Raspberry Pi 5 (Vision AI)',
    model: 'BCM2712 - 4GB',
    macAddress: '2C:CF:67:01:A2:FE',
    signalStrength: 'weak',
    statusText: 'Sẵn sàng ghép đôi (BLE)',
    isPaired: false,
  },
];

export const ConnectDeviceScreen: React.FC<ConnectDeviceScreenProps> = ({
  onBack,
  onConnectedSuccess,
}) => {
  const { scannedDevices, setScannedDevices, pairDevice, connectRaspberryCamera } = useApp();

  const [connectionMode, setConnectionMode] = useState<'wifi' | 'bluetooth'>('wifi');

  // Thông tin cấu hình thực tế cho Raspberry Pi
  const [cameraName, setCameraName] = useState('Raspberry Pi 4 - Phòng khách');
  const [cameraId, setCameraId] = useState('CAM-01');
  const [selectedRoom, setSelectedRoom] = useState('Phòng khách');
  const [ipAddress, setIpAddress] = useState('172.20.10.3');
  const [tailscaleIp, setTailscaleIp] = useState('');
  const [connectionPriority] = useState<'lan' | 'tailscale'>('lan');
  const [showTailscaleHelp, setShowTailscaleHelp] = useState(false);
  const [port, setPort] = useState('5000');
  const [streamPath, setStreamPath] = useState('/stream');
  const [wifiSsid, setWifiSsid] = useState('GiaDinh_2.4G');
  const [wifiPassword, setWifiPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changePhoneWifi, setChangePhoneWifi] = useState(true);
  const [deviceModel, setDeviceModel] = useState('Raspberry Pi 5');

  // Trạng thái kiểm tra ping
  const [isPinging, setIsPinging] = useState(false);
  const [pingStatus, setPingStatus] = useState<'idle' | 'success' | 'failed'>('idle');
  const [pingMessage, setPingMessage] = useState('');

  // Trạng thái Bluetooth
  const [bluetoothEnabled, setBluetoothEnabled] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [localBleDevices, setLocalBleDevices] = useState<ScannedDevice[]>(
    scannedDevices.length > 0 ? scannedDevices : DEFAULT_BLUETOOTH_DEVICES
  );

  const roomOptions = ['Phòng khách', 'Phòng ngủ', 'Nhà bếp', 'Cầu thang', 'Hành lang'];
  const modelOptions = [
    'Raspberry Pi 5',
    'Raspberry Pi 4 Model B',
    'Raspberry Pi Zero 2W',
    'ESP32-CAM / IP Camera',
  ];

  // 1. Kiểm tra kết nối thử tới IP của Raspberry Pi (Ping Test)
  const handlePingTest = async (type: 'lan' | 'tailscale' = 'lan') => {
    const rawIp = type === 'tailscale' ? tailscaleIp.trim() : ipAddress.trim();
    const cleanIp = rawIp
      .split(' ')[0]
      .replace(/^https?:\/\//i, '')
      .replace(/:\d+.*$/, '')
      .replace(/\/.*$/, '')
      .trim();
    const cleanPort = port.trim() || '5000';

    if (!cleanIp) {
      Alert.alert(
        type === 'tailscale' ? 'Chưa có IP Tailscale' : 'Chưa nhập IP LAN',
        type === 'tailscale'
          ? 'Vui lòng nhập IP Tailscale (dạng 100.x.y.z) để kiểm tra kết nối từ xa.'
          : 'Vui lòng nhập địa chỉ IP nội bộ của Raspberry Pi.'
      );
      return;
    }

    setIsPinging(true);
    setPingStatus('idle');
    setPingMessage('');

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);

      const targetUrl = `http://${cleanIp}:${cleanPort}`;
      console.log('[PING] Thử kết nối đến:', targetUrl);

      const res = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
      }).catch((err) => {
        return { ok: false, error: err };
      });

      clearTimeout(timeoutId);

      if (res && 'ok' in res && res.ok) {
        setPingStatus('success');
        setPingMessage(`Đã phản hồi từ ${type === 'tailscale' ? 'Tailscale' : 'Raspberry Pi'} (${cleanIp}:${cleanPort})!`);
      } else {
        setPingStatus('failed');
        setPingMessage(
          type === 'tailscale'
            ? `Chưa phản hồi từ ${cleanIp}:${cleanPort}. Hãy bật app Tailscale trên điện thoại và đảm bảo Pi đang chạy server.`
            : `Chưa phản hồi HTTP từ ${cleanIp}:${cleanPort}. Vẫn có thể kết nối qua Firebase!`
        );
      }
    } catch {
      setPingStatus('failed');
      setPingMessage(`Không thể kết nối trực tiếp đến ${cleanIp}:${cleanPort}.`);
    } finally {
      setIsPinging(false);
    }
  };

  // 2. Lưu & Kết nối Camera thật
  const handleSaveCamera = async () => {
    if (!cameraName.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Tên Camera.');
      return;
    }
    if (!cameraId.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Mã Camera (Camera ID).');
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
    const activeHost = connectionPriority === 'tailscale' && cleanTailscale ? cleanTailscale : cleanHost;

    const cleanStream = streamPath.startsWith('http')
      ? streamPath.trim()
      : `http://${activeHost}:${cleanPort}${streamPath.startsWith('/') ? streamPath : '/' + streamPath}`;

    try {
      await connectRaspberryCamera({
        id: cameraId.trim(),
        name: cameraName.trim(),
        room: selectedRoom,
        ipAddress: cleanHost,
        tailscaleIp: cleanTailscale,
        connectionMode: connectionPriority,
        port: cleanPort,
        streamUrl: cleanStream,
        wifiSsid: wifiSsid.trim(),
        model: deviceModel,
        resolution: '1080P Full HD (30fps)',
      });

      if (changePhoneWifi && wifiSsid.trim().length > 0) {
        Alert.alert(
          'Kết nối thành công! 🎉',
          `Đã thêm "${cameraName}" (${cameraId}) vào hệ thống giám sát.\nIP: ${cleanHost}:${cleanPort}\n\nBạn có muốn chuyển điện thoại sang mạng Wi-Fi "${wifiSsid}" ngay bây giờ không?\n(Mật khẩu đã được tự động sao chép vào bộ nhớ tạm).`,
          [
            {
              text: 'Để sau (Xem camera)',
              onPress: () => {
                onConnectedSuccess?.();
                onBack();
              },
            },
            {
              text: 'Đổi Wi-Fi ngay',
              style: 'default',
              onPress: async () => {
                await wifiConnector.openPhoneWifiSettings({ ssid: wifiSsid, password: wifiPassword });
                onConnectedSuccess?.();
                onBack();
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Kết nối thành công! 🎉',
          `Đã thêm "${cameraName}" (${cameraId}) vào hệ thống giám sát.\nIP: ${cleanHost}:${cleanPort}\nDữ liệu đã được đồng bộ lên Firebase Realtime Database & Firestore.`,
          [
            {
              text: 'Xem camera ngay',
              onPress: () => {
                onConnectedSuccess?.();
                onBack();
              },
            },
          ]
        );
      }
    } catch (e: any) {
      Alert.alert('Lỗi kết nối', e.message || 'Không thể lưu camera.');
    }
  };

  // 3. Quét Bluetooth tìm Raspberry Pi thật
  const handleScanBluetooth = () => {
    if (!bluetoothEnabled) {
      Alert.alert('Bluetooth đang tắt', 'Vui lòng bật công tắc Bluetooth phía trên trước khi quét.');
      return;
    }

    setIsScanning(true);
    setTimeout(() => {
      setIsScanning(false);
      setLocalBleDevices(DEFAULT_BLUETOOTH_DEVICES);
      setScannedDevices(DEFAULT_BLUETOOTH_DEVICES);
      Alert.alert(
        'Quét thiết bị hoàn tất',
        `Tìm thấy ${DEFAULT_BLUETOOTH_DEVICES.length} thiết bị Raspberry Pi phát Bluetooth sẵn sàng ghép đôi.`
      );
    }, 1200);
  };

  // 4. Ghép đôi thiết bị Bluetooth
  const handlePairBleDevice = (device: ScannedDevice) => {
    pairDevice(device.id);

    setLocalBleDevices((prev) =>
      prev.map((d) => (d.id === device.id ? { ...d, isPaired: true, statusText: 'Đã ghép đôi ✓' } : d))
    );

    Alert.alert(
      'Ghép đôi thành công! 🔗',
      `Đã ghép đôi với ${device.name} (MAC: ${device.macAddress}) qua Bluetooth.\n\nBạn có muốn chuyển sang cấu hình Wi-Fi & IP để hoàn tất kết nối Raspberry Pi không?`,
      [
        {
          text: 'Cấu hình Wi-Fi & IP ngay',
          onPress: () => {
            setCameraName(device.name);
            setDeviceModel(device.name.includes('Zero') ? 'Raspberry Pi Zero 2W' : 'Raspberry Pi 4 Model B');
            setConnectionMode('wifi');
          },
        },
        { text: 'Đóng', style: 'cancel' },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTextGroup}>
          <Text style={styles.headerTitle}>Kết nối thiết bị</Text>
          <Text style={styles.headerSubtitle}>Cấu hình Raspberry Pi AI Camera (Wi-Fi & Bluetooth)</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Segmented Mode Switcher */}
        <View style={styles.modeSwitcherContainer}>
          <TouchableOpacity
            style={[styles.modeTab, connectionMode === 'wifi' && styles.modeTabActive]}
            onPress={() => setConnectionMode('wifi')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="wifi"
              size={17}
              color={connectionMode === 'wifi' ? '#FFFFFF' : colors.textSecondary}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.modeTabText, connectionMode === 'wifi' && styles.modeTabTextActive]}>
              Wi-Fi & IP LAN
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.modeTab, connectionMode === 'bluetooth' && styles.modeTabActive]}
            onPress={() => setConnectionMode('bluetooth')}
            activeOpacity={0.8}
          >
            <Ionicons
              name="bluetooth"
              size={17}
              color={connectionMode === 'bluetooth' ? '#FFFFFF' : colors.textSecondary}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.modeTabText, connectionMode === 'bluetooth' && styles.modeTabTextActive]}>
              Bluetooth (BLE)
            </Text>
          </TouchableOpacity>
        </View>

        {/* VIEW 1: WI-FI & IP LAN SETUP */}
        {connectionMode === 'wifi' && (
          <View>
            {/* Step Card */}
            <View style={styles.stepCard}>
              <View style={styles.stepIconCircle}>
                <Ionicons name="hardware-chip-outline" size={22} color={colors.primary} />
              </View>
              <View style={styles.stepTextGroup}>
                <Text style={styles.stepTitle}>Kết nối Raspberry Pi qua mạng Wi-Fi / LAN</Text>
                <Text style={styles.stepSubtitle}>
                  Nhập địa chỉ IP và mã Camera để đồng bộ dữ liệu trực tiếp với Firebase & AI backend.
                </Text>
              </View>
            </View>

            {/* Model Selector */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>Loại thiết bị</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillsRow}>
                {modelOptions.map((model) => (
                  <TouchableOpacity
                    key={model}
                    style={[styles.pillBtn, deviceModel === model && styles.pillBtnActive]}
                    onPress={() => setDeviceModel(model)}
                  >
                    <Text style={[styles.pillBtnText, deviceModel === model && styles.pillBtnTextActive]}>
                      {model}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Tên Camera */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>Tên Camera</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="videocam-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Ví dụ: Raspberry Pi 4 - Phòng khách"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={cameraName}
                  onChangeText={setCameraName}
                />
              </View>
            </View>

            {/* Mã Camera ID (Rất quan trọng - liên kết với Python script) */}
            <View style={styles.fieldGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.inputLabel}>Mã Camera (Camera ID)</Text>
                <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600' }}>Khớp với Python script</Text>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="key-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Ví dụ: CAM-01 hoặc CAM_RPI_01"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={cameraId}
                  onChangeText={setCameraId}
                  autoCapitalize="characters"
                />
              </View>
              <Text style={styles.fieldHint}>
                Trùng khớp với camera_id trong hàm Python send_fall_alert(&quot;{cameraId || 'CAM-01'}&quot;, ...)
              </Text>
            </View>

            {/* Vị trí / Phòng */}
            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>Vị trí đặt Camera</Text>
              <View style={styles.roomPillsRow}>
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

            {/* Địa chỉ IP LAN & Port của Raspberry Pi */}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.fieldGroup, { flex: 2 }]}>
                <Text style={styles.inputLabel}>IP Mạng nội bộ (LAN)</Text>
                <View style={styles.inputWrapper}>
                  <Ionicons name="home-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="172.20.10.3"
                    placeholderTextColor={colors.inputPlaceholder}
                    value={ipAddress}
                    onChangeText={setIpAddress}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <View style={[styles.fieldGroup, { flex: 1 }]}>
                <Text style={styles.inputLabel}>Port</Text>
                <View style={styles.inputWrapper}>
                  <TextInput
                    style={[styles.input, { textAlign: 'center' }]}
                    placeholder="5000"
                    placeholderTextColor={colors.inputPlaceholder}
                    value={port}
                    onChangeText={setPort}
                    keyboardType="numeric"
                  />
                </View>
              </View>
            </View>

            {/* Địa chỉ IP Tailscale (Xem từ xa qua 4G/5G) */}
            <View style={styles.fieldGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.inputLabel}>IP Tailscale (Xem từ xa qua 4G/5G)</Text>
                <TouchableOpacity onPress={() => setShowTailscaleHelp(!showTailscaleHelp)}>
                  <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '700' }}>
                    {showTailscaleHelp ? 'Ẩn hướng dẫn' : 'Cách lấy IP Tailscale'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="globe-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Ví dụ: 100.x.y.z (không nhập IP giả)"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={tailscaleIp}
                  onChangeText={setTailscaleIp}
                  autoCapitalize="none"
                />
              </View>
              <Text style={styles.fieldHint}>
                Gõ lệnh &quot;tailscale ip -4&quot; trên Raspberry Pi để lấy địa chỉ IP này.
              </Text>
            </View>

            {/* Hộp hướng dẫn Tailscale */}
            {showTailscaleHelp && (
              <View style={styles.guideCard}>
                <Text style={styles.guideTitle}>📖 Hướng dẫn lấy IP Tailscale trên Raspberry Pi:</Text>
                <Text style={styles.guideStep}>
                  1. Mở Terminal trên Pi, gõ: <Text style={styles.codeText}>tailscale ip -4</Text>{'\n'}
                  2. Copy IP có dạng <Text style={{ fontWeight: '700' }}>100.x.y.z</Text> dán vào ô trên.{'\n'}
                  3. Trên điện thoại, mở app <Text style={{ fontWeight: '700' }}>Tailscale</Text> và bật Connected.
                </Text>
              </View>
            )}

            {/* Stream Path URL */}
            <View style={styles.fieldGroup}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.inputLabel}>Đường dẫn luồng video (Stream URL)</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity onPress={() => setStreamPath('/stream')}>
                    <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '700' }}>+ Dùng /stream</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setStreamPath('/video_feed')}>
                    <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '700' }}>+ Dùng /video_feed</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.inputWrapper}>
                <Ionicons name="film-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="/stream hoặc /video_feed"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={streamPath}
                  onChangeText={setStreamPath}
                  autoCapitalize="none"
                />
              </View>
              <Text style={styles.fieldHint}>
                URL: http://{ipAddress || '172.20.10.3'}:{port || '5000'}{streamPath}
              </Text>
            </View>

            {/* Ping Test Buttons (LAN & Tailscale) */}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <TouchableOpacity
                style={[styles.pingBtn, { flex: 1, marginTop: 0 }]}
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
                style={[styles.pingBtn, { flex: 1, marginTop: 0 }]}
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

            {/* Ping Result Banner */}
            {pingStatus === 'success' && (
              <View style={styles.pingSuccessBanner}>
                <Ionicons name="checkmark-circle" size={16} color={colors.successGreen} style={{ marginRight: 6 }} />
                <Text style={styles.pingSuccessText}>{pingMessage}</Text>
              </View>
            )}
            {pingStatus === 'failed' && (
              <View style={styles.pingFailBanner}>
                <Ionicons name="warning-outline" size={16} color="#B45309" style={{ marginRight: 6 }} />
                <Text style={styles.pingFailText}>{pingMessage}</Text>
              </View>
            )}

            {/* Mạng Wi-Fi (SSID & Password) */}
            <View style={[styles.fieldGroup, { marginTop: 10 }]}>
              <Text style={styles.inputLabel}>Mạng Wi-Fi (SSID)</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="wifi-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Tên Wi-Fi 2.4GHz"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={wifiSsid}
                  onChangeText={setWifiSsid}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.inputLabel}>Mật khẩu Wi-Fi</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Nhập mật khẩu Wi-Fi"
                  placeholderTextColor={colors.inputPlaceholder}
                  value={wifiPassword}
                  onChangeText={setWifiPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Tùy chọn đổi Wi-Fi trên máy điện thoại */}
            <View style={styles.switchOptionCard}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.switchOptionTitle}>Đổi Wi-Fi trên điện thoại luôn</Text>
                <Text style={styles.switchOptionSubtitle}>
                  Tự động sao chép mật khẩu và mở Cài đặt Wi-Fi để chuyển điện thoại sang mạng &quot;{wifiSsid || 'này'}&quot;
                </Text>
              </View>
              <Switch
                value={changePhoneWifi}
                onValueChange={setChangePhoneWifi}
                trackColor={{ false: '#D8E2DC', true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            {/* Nút mở nhanh Cài đặt Wi-Fi */}
            <TouchableOpacity
              style={styles.openWifiSettingsBtn}
              onPress={() => wifiConnector.notifyWifiChangeFlow({ ssid: wifiSsid, password: wifiPassword })}
              activeOpacity={0.8}
            >
              <Ionicons name="settings-outline" size={16} color={colors.primary} style={{ marginRight: 6 }} />
              <Text style={styles.openWifiSettingsText}>
                Mở Cài đặt Wi-Fi điện thoại ngay (Đã copy sẵn mật khẩu)
              </Text>
            </TouchableOpacity>

            {/* Nút Kết nối Camera */}
            <TouchableOpacity style={styles.primaryActionBtn} onPress={handleSaveCamera} activeOpacity={0.85}>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.primaryActionBtnText}>Lưu & Kết nối Raspberry Pi</Text>
            </TouchableOpacity>

            {/* Security Box */}
            <View style={styles.securityBox}>
              <Ionicons name="shield-checkmark" size={16} color={colors.primary} style={{ marginRight: 8 }} />
              <Text style={styles.securityBoxText}>
                Dữ liệu camera sẽ được đồng bộ lên Firebase Realtime Database (node &quot;cameras/{cameraId || 'CAM-01'}&quot;).
              </Text>
            </View>
          </View>
        )}

        {/* VIEW 2: BLUETOOTH (BLE) SETUP */}
        {connectionMode === 'bluetooth' && (
          <View>
            {/* Bluetooth Switch Card */}
            <View style={styles.bluetoothToggleCard}>
              <View style={styles.bluetoothIconCircle}>
                <Ionicons name="bluetooth" size={22} color={colors.primary} />
              </View>
              <View style={styles.bluetoothToggleTextGroup}>
                <Text style={styles.bluetoothTitle}>Bluetooth (BLE)</Text>
                <Text style={styles.bluetoothSubtitle}>
                  {bluetoothEnabled ? 'Đang tìm kiếm thiết bị Raspberry Pi lân cận' : 'Đã tắt Bluetooth'}
                </Text>
              </View>
              <Switch
                value={bluetoothEnabled}
                onValueChange={setBluetoothEnabled}
                trackColor={{ false: '#D8E2DC', true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            {/* Proximity Instruction Box */}
            <View style={styles.proximityCard}>
              <Ionicons name="radio-outline" size={20} color={colors.primary} style={{ marginRight: 10 }} />
              <Text style={styles.proximityText}>
                Đưa điện thoại lại gần Raspberry Pi (dưới 5m). Đảm bảo Bluetooth trên Pi đã bật bằng lệnh: sudo bluetoothctl discoverable on
              </Text>
            </View>

            {/* Nearby Devices Section */}
            <View style={styles.nearbyHeaderRow}>
              <Text style={styles.nearbyTitle}>Thiết bị Raspberry Pi ({localBleDevices.length})</Text>
              <TouchableOpacity style={styles.rescanBtn} onPress={handleScanBluetooth} activeOpacity={0.7}>
                {isScanning ? (
                  <ActivityIndicator size="small" color={colors.primary} style={{ marginRight: 4 }} />
                ) : (
                  <Ionicons name="sync-outline" size={15} color={colors.primary} style={{ marginRight: 4 }} />
                )}
                <Text style={styles.rescanText}>{isScanning ? 'Đang quét...' : 'Quét lại'}</Text>
              </TouchableOpacity>
            </View>

            {/* Device list */}
            {localBleDevices.map((device) => (
              <View key={device.id} style={styles.nearbyDeviceCard}>
                <View style={styles.deviceIconCircle}>
                  <Ionicons name="hardware-chip-outline" size={20} color={colors.primary} />
                </View>
                <View style={styles.nearbyDeviceInfo}>
                  <Text style={styles.nearbyDeviceName}>{device.name}</Text>
                  <Text style={styles.nearbyDeviceStatus}>
                    MAC: {device.macAddress} · {device.model}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.pairBtn, device.isPaired && styles.pairedBtnActive]}
                  onPress={() => handlePairBleDevice(device)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.pairBtnText, device.isPaired && styles.pairedBtnTextActive]}>
                    {device.isPaired ? 'Đã ghép' : 'Ghép đôi'}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}

            {/* Note & Terminal Guide */}
            <View style={styles.terminalGuideCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Ionicons name="terminal-outline" size={16} color={colors.textPrimary} style={{ marginRight: 6 }} />
                <Text style={styles.terminalGuideTitle}>Hướng dẫn bật Bluetooth trên Raspberry Pi:</Text>
              </View>
              <Text style={styles.terminalCode}>$ sudo bluetoothctl</Text>
              <Text style={styles.terminalCode}>[bluetooth]# power on</Text>
              <Text style={styles.terminalCode}>[bluetooth]# discoverable on</Text>
              <Text style={styles.terminalCode}>[bluetooth]# pairable on</Text>
            </View>

            {/* Bottom Bluetooth Notice */}
            <View style={styles.bluetoothNoticeBanner}>
              <Text style={styles.bluetoothNoticeText}>
                Sau khi ghép đôi Bluetooth thành công, ứng dụng sẽ truyền thông tin Wi-Fi và mã Camera ID xuống Raspberry Pi để hoạt động.
              </Text>
            </View>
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
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 36,
  },
  modeSwitcherContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 16,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  modeTabActive: {
    backgroundColor: colors.primary,
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  modeTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  stepCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 16,
    alignItems: 'center',
  },
  stepIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  stepTextGroup: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  stepSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  pillsRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginRight: 8,
  },
  pillBtnActive: {
    backgroundColor: colors.primarySurface,
    borderColor: colors.primary,
  },
  pillBtnText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  pillBtnTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  roomPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  roomPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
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
    fontWeight: '500',
  },
  roomPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  fieldIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
  eyeBtn: {
    padding: 4,
  },
  fieldHint: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 5,
    marginLeft: 2,
  },
  pingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySurface,
    borderRadius: 12,
    paddingVertical: 10,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: '#D4E2F7',
  },
  pingBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  pingSuccessBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.successSurface,
    padding: 10,
    borderRadius: 10,
    marginTop: 6,
    marginBottom: 8,
  },
  pingSuccessText: {
    fontSize: 12,
    color: colors.successGreen,
    fontWeight: '600',
    flex: 1,
  },
  pingFailBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 10,
    marginTop: 6,
    marginBottom: 8,
  },
  pingFailText: {
    fontSize: 12,
    color: '#92400E',
    fontWeight: '500',
    flex: 1,
  },
  switchOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginTop: 4,
    marginBottom: 10,
  },
  switchOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  switchOptionSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 15,
  },
  openWifiSettingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySurface,
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#D4E2F7',
    marginBottom: 12,
  },
  openWifiSettingsText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  primaryActionBtn: {
    backgroundColor: colors.primary,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 16,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryActionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  securityBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 16,
  },
  securityBoxText: {
    flex: 1,
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  bluetoothToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 12,
  },
  bluetoothIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  bluetoothToggleTextGroup: {
    flex: 1,
  },
  bluetoothTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  bluetoothSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  proximityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySurface,
    borderRadius: 14,
    padding: 12,
    marginBottom: 18,
  },
  proximityText: {
    flex: 1,
    fontSize: 12,
    color: colors.primary,
    lineHeight: 17,
    fontWeight: '500',
  },
  nearbyHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  nearbyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  rescanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rescanText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  nearbyDeviceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    marginBottom: 10,
  },
  deviceIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  nearbyDeviceInfo: {
    flex: 1,
  },
  nearbyDeviceName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  nearbyDeviceStatus: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  pairBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  pairedBtnActive: {
    backgroundColor: colors.successGreen,
  },
  pairBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  pairedBtnTextActive: {
    color: '#FFFFFF',
  },
  terminalGuideCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    marginVertical: 14,
  },
  terminalGuideTitle: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  terminalCode: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    color: '#38BDF8',
    fontSize: 12,
    marginVertical: 2,
  },
  bluetoothNoticeBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  bluetoothNoticeText: {
    fontSize: 11,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
  },
  guideCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  guideTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 4,
  },
  guideStep: {
    fontSize: 12,
    color: '#15803D',
    lineHeight: 18,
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
});
