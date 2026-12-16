import { Platform, Linking, Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';

export interface WifiCredentials {
  ssid: string;
  password?: string;
  isWpa?: boolean;
}

export const wifiConnector = {
  // Tạo chuỗi mã QR Wi-Fi tiêu chuẩn quốc tế (Quét bằng Camera điện thoại để đổi mạng 1 chạm)
  getWifiQrString(credentials: WifiCredentials): string {
    const { ssid, password = '', isWpa = true } = credentials;
    const type = isWpa ? 'WPA' : 'nopass';
    return `WIFI:T:${type};S:${ssid};P:${password};;`;
  },

  // Mở màn hình Cài đặt Wi-Fi trên điện thoại & Sao chép sẵn mật khẩu vào bộ nhớ tạm
  async openPhoneWifiSettings(credentials: WifiCredentials): Promise<void> {
    const { password } = credentials;

    // 1. Sao chép mật khẩu vào Clipboard nếu có
    if (password && password.trim().length > 0) {
      try {
        await Clipboard.setStringAsync(password.trim());
      } catch (e) {
        console.warn('[WIFI] Lỗi sao chép mật khẩu:', e);
      }
    }

    // 2. Chuyển hướng trực tiếp vào Cài đặt Wi-Fi của điện thoại
    try {
      if (Platform.OS === 'ios') {
        // Trên iPhone: URL Scheme mở thẳng màn hình Wi-Fi trong Cài đặt iOS
        const wifiUrls = ['App-Prefs:root=WIFI', 'App-Prefs:WIFI', 'app-settings:'];
        let opened = false;
        for (const url of wifiUrls) {
          try {
            const canOpen = await Linking.canOpenURL(url);
            if (canOpen) {
              await Linking.openURL(url);
              opened = true;
              break;
            }
          } catch {}
        }
        if (!opened) {
          await Linking.openSettings();
        }
      } else {
        // Trên Android: Mở Intent Cài đặt Wi-Fi
        try {
          await Linking.sendIntent('android.settings.WIFI_SETTINGS');
        } catch {
          await Linking.openSettings();
        }
      }
    } catch (error) {
      console.warn('[WIFI] Không thể mở Cài đặt Wi-Fi:', error);
      await Linking.openSettings();
    }
  },

  // Hướng dẫn thông báo khi lưu Wi-Fi
  notifyWifiChangeFlow(credentials: WifiCredentials, onConfirmOpenSettings?: () => void) {
    const hasPassword = Boolean(credentials.password && credentials.password.trim().length > 0);
    const passHint = hasPassword
      ? `\n\n📋 Mật khẩu Wi-Fi đã được tự động sao chép vào bộ nhớ tạm (chỉ cần chạm giữ và Dán).`
      : '';

    Alert.alert(
      'Đổi Wi-Fi trên điện thoại',
      `Bạn có muốn mở Cài đặt Wi-Fi để chuyển điện thoại sang mạng "${credentials.ssid}" không?${passHint}`,
      [
        { text: 'Để sau', style: 'cancel' },
        {
          text: 'Mở Cài đặt Wi-Fi ngay',
          onPress: async () => {
            await this.openPhoneWifiSettings(credentials);
            onConfirmOpenSettings?.();
          },
        },
      ]
    );
  },
};

