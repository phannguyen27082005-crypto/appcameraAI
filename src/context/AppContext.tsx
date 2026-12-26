import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Alert, Linking, Platform } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import {
  UserProfile,
  EmergencyContact,
  CameraDevice,
  AlertEvent,
  AppNotification,
  ScannedDevice,
} from '../types';
import { mockUser } from '../mock/mockData';
import { firebaseService, PythonRealtimeAlert } from '../services/firebaseService';
import {
  extractAlertCameraId,
  registerDevicePushToken,
  showFallLocalNotification,
  startContinuousFallVibration,
  stopFallVibration,
} from '../services/fallAlertService';
import { authStorage } from '../services/authStorage';
import { cameraStorage } from '../services/cameraStorage';
import { activityStorage } from '../services/activityStorage';
import { profileStorage, EditableProfile } from '../services/profileStorage';
import { eventDate } from '../utils/eventDates';

export interface AddCameraParams {
  id: string;
  name: string;
  room: string;
  ipAddress: string;
  tailscaleIp?: string;
  connectionMode?: 'lan' | 'tailscale' | 'auto';
  port?: number;
  streamUrl?: string;
  wifiSsid?: string;
  model?: string;
  resolution?: string;
}

interface AppContextType {
  user: UserProfile;
  updatePersonalProfile: (profile: EditableProfile) => Promise<void>;
  isAuthenticated: boolean;
  cameras: CameraDevice[];
  activeCamera: CameraDevice | null;
  setActiveCamera: (cam: CameraDevice | null) => void;
  events: AlertEvent[];
  notifications: AppNotification[];
  scannedDevices: ScannedDevice[];
  setScannedDevices: React.Dispatch<React.SetStateAction<ScannedDevice[]>>;
  unreadNotificationsCount: number;
  isSimulatingFall: boolean;
  activeRealtimeAlertKey: string | null;
  registeredEmailHint: string | null;
  setRegisteredEmailHint: (email: string | null) => void;
  showCallModal: boolean;
  setShowCallModal: (show: boolean) => void;
  loginUser: (email: string, pass: string) => Promise<UserProfile>;
  registerUser: (name: string, phone: string, email: string, pass: string) => Promise<UserProfile>;
  logoutUser: () => Promise<void>;
  addEmergencyContact: (name: string, relationship: string, phone: string, isPrimary?: boolean) => void;
  deleteEmergencyContact: (contactId: string) => void;
  setPrimaryEmergencyContact: (contactId: string) => void;
  callContact: (contact: EmergencyContact) => void;
  toggleSimulateFall: () => void;
  markAllNotificationsAsRead: () => void;
  markNotificationAsRead: (id: string) => void;
  pairDevice: (deviceId: string) => void;
  connectWifiCamera: (deviceName: string, wifiSsid: string) => void;
  connectRaspberryCamera: (params: AddCameraParams) => Promise<CameraDevice>;
  updateCameraDevice: (oldId: string, updatedCamera: CameraDevice) => Promise<CameraDevice>;
  deleteCameraDevice: (cameraId: string) => Promise<void>;
  triggerEmergencyCall: () => void;
  verifyEvent: (eventId: string, isSafe: boolean) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const seenAlerts = useRef(new Set<string>());
  const [user, setUser] = useState<UserProfile>(mockUser);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [activeCamera, setActiveCamera] = useState<CameraDevice | null>(null);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [scannedDevices, setScannedDevices] = useState<ScannedDevice[]>([]);
  const isSimulatingFall = events.some(event => event.status === 'pending' && !event.id.startsWith('demo_'));
  const [activeRealtimeAlertKey, setActiveRealtimeAlertKey] = useState<string | null>(null);
  const [registeredEmailHint, setRegisteredEmailHint] = useState<string | null>(null);
  const [showCallModal, setShowCallModal] = useState<boolean>(false);

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  useEffect(() => {
    if (!isAuthenticated) return;
    void activityStorage.save(user.id, { events, notifications }).catch(() => {
      console.warn('[ACTIVITY] Không thể lưu lịch sử trên thiết bị.');
    });
  }, [events, notifications, user.id, isAuthenticated]);

  // Load cameras after login so cloud reads use the authenticated session.
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    // 1. Tải camera từ Local Storage trước (nhanh nhất)
    cameraStorage.getSavedCameras().then((localCameras) => {
      if (cancelled) return;
      if (localCameras.length > 0) {
        setCameras(localCameras);
        setActiveCamera(localCameras[0]);
      }

      // 2. Đồng bộ thêm từ Firebase (Firestore & RTDB)
      firebaseService.getCameras().then((cloudCameras) => {
        if (cancelled) return;
        if (cloudCameras.length > 0) {
          const mergedMap = new Map<string, CameraDevice>();
          localCameras.forEach((c) => mergedMap.set(c.id, c));
          cloudCameras.forEach((c) => mergedMap.set(c.id, c));
          const merged = Array.from(mergedMap.values());
          setCameras(merged);
          setActiveCamera((prev) => prev || merged[0]);
          void cameraStorage.saveCameras(merged).catch(() => console.warn('[CAMERA] Không thể lưu cấu hình.'));
        }
      }).catch(() => console.warn('[CAMERA] Không thể đồng bộ camera.'));
    }).catch(() => console.warn('[CAMERA] Không thể đọc camera đã lưu.'));
    return () => { cancelled = true; };
  }, [isAuthenticated, user.id]);

  const verifyEvent = useCallback(async (eventId: string, isSafe: boolean) => {
    stopFallVibration();
    const status = isSafe ? 'confirmed_safe' : 'false_alarm';
    const statusLabel = isSafe ? 'Đã xác nhận an toàn' : 'Cảnh báo nhầm';
    if (!eventId.startsWith('demo_')) {
      try { await firebaseService.acknowledgeAlert(eventId, status); }
      catch { Alert.alert('Chưa xác nhận được', 'Kiểm tra kết nối mạng rồi thử lại. Cảnh báo vẫn đang chờ xử lý.'); return; }
    }
    setEvents(prev => prev.map(event => event.id === eventId ? { ...event, status, statusLabel } : event));
    setNotifications(prev => prev.map(item => item.relatedEventId === eventId ? { ...item, isRead: true } : item));
    setActiveRealtimeAlertKey(current => current === eventId ? null : current);
  }, []);

  const triggerEmergencyCall = useCallback(() => {
    if (user.emergencyContacts.length === 0) {
      Alert.alert(
        'Chưa có người liên hệ',
        'Bạn chưa thiết lập số điện thoại người liên hệ khẩn cấp. Vui lòng vào mục Tài khoản > Người liên hệ khẩn cấp để thêm số.',
        [{ text: 'Đã hiểu' }]
      );
      return;
    }
    setShowCallModal(true);
  }, [user.emergencyContacts]);

  const camerasRef = useRef<CameraDevice[]>([]);
  const activeCameraRef = useRef<CameraDevice | null>(null);
  useEffect(() => {
    camerasRef.current = cameras;
    activeCameraRef.current = activeCamera;
  }, [cameras, activeCamera]);

  // Đăng ký quyền thông báo & FCM token sau khi đăng nhập
  useEffect(() => {
    if (!isAuthenticated) return;
    void registerDevicePushToken().then(result => {
      if (result.success) console.info('[FCM] Đã đăng ký nhận thông báo.');
      else console.warn(`[FCM] ${result.message}`);
    });
  }, [isAuthenticated, user.id]);

  const handledNotificationRef = useRef<string | null>(null);
  const handleOpenedNotification = useCallback((response: Notifications.NotificationResponse | null) => {
    if (!response || !isAuthenticated) return;
    const responseId = response.notification.request.identifier;
    if (handledNotificationRef.current === responseId) return;
    handledNotificationRef.current = responseId;
    stopFallVibration();
    const data = response.notification.request.content.data as Record<string, unknown> | undefined;
    const eventId = typeof data?.eventId === 'string' ? data.eventId : undefined;
    if (eventId) {
      setNotifications(prev => prev.map(n => n.relatedEventId === eventId ? { ...n, isRead: true } : n));
    }
    const camId = extractAlertCameraId(data);
    if (camId) {
      router.push({ pathname: '/camera/[cameraId]', params: { cameraId: camId } });
    } else if (data?.type === 'fall_alert') {
      router.push('/(tabs)/history');
    }
    Notifications.clearLastNotificationResponse();
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || Platform.OS === 'web') return;
    const initial = Notifications.getLastNotificationResponse();
    const timer = initial ? setTimeout(() => handleOpenedNotification(initial), 0) : null;
    const receivedSub = Notifications.addNotificationReceivedListener(notification => {
      const data = notification.request.content.data as Record<string, unknown> | undefined;
      if (data?.type === 'fall_alert' && !data?.isTest) {
        startContinuousFallVibration();
      }
    });
    const responseSub = Notifications.addNotificationResponseReceivedListener(handleOpenedNotification);
    return () => {
      if (timer) clearTimeout(timer);
      receivedSub.remove();
      responseSub.remove();
    };
  }, [isAuthenticated, handleOpenedNotification]);

  // 1. Đồng bộ toàn bộ cảnh báo té ngã từ Firebase Realtime Database (node "alerts") vào Lịch sử & Thông báo
  useEffect(() => {
    if (!isAuthenticated) return;
    let initialSync = true;
    const unsubscribe = firebaseService.subscribeToAlertFeed((alerts: PythonRealtimeAlert[]) => {
      const toStatus = (alert: PythonRealtimeAlert): { status: AlertEvent['status']; statusLabel: string } => {
        if (alert.status === 'false_alarm') return { status: 'false_alarm', statusLabel: 'Cảnh báo nhầm' };
        if (alert.acknowledged || alert.status === 'confirmed_safe') return { status: 'confirmed_safe', statusLabel: 'Đã xác nhận an toàn' };
        return { status: 'pending', statusLabel: 'Chờ xác nhận' };
      };

      const incomingEvents: AlertEvent[] = [];
      const incomingNotifs: AppNotification[] = [];
      const newlyTriggered: { key: string; alert: PythonRealtimeAlert; roomName: string; confidencePct: number }[] = [];

      for (const alert of alerts) {
        const alertKey = alert.key || `alert_${alert.timestamp}`;
        const now = eventDate(alert.timestamp);
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}`;
        const normalizedCamId = extractAlertCameraId({ cameraId: alert.camera_id }) || alert.camera_id.trim().toUpperCase();
        const targetCam = camerasRef.current.find((c) => c.id === normalizedCamId || c.id === alert.camera_id) || activeCameraRef.current;
        const roomName = targetCam ? targetCam.room : (normalizedCamId === 'CAM-01' ? 'Phòng khách' : normalizedCamId);
        const confidencePct =
          typeof alert.confidence === 'number'
            ? Math.round(Math.max(0, Math.min(1, alert.confidence)) * 100)
            : 0;
        const { status, statusLabel } = toStatus(alert);

        incomingEvents.push({
          id: alertKey,
          cameraId: normalizedCamId,
          type: 'fall',
          title: `Phát hiện té ngã (${normalizedCamId})`,
          location: roomName,
          room: roomName,
          timestamp: timeStr,
          rawDate: now.toISOString(),
          dateGroup: 'Hôm nay',
          status,
          statusLabel,
          confidencePercent: confidencePct,
          clipDurationSeconds: 15,
          notes: `Tín hiệu gửi từ Camera AI IoT (${alert.camera_id}).`,
        });

        incomingNotifs.push({
          id: `notif_${alertKey}`,
          type: 'fall_alert',
          title: '🚨 CẢNH BÁO TÉ NGÃ TỪ AI CAMERA!',
          description: `Camera ${alert.camera_id} (${roomName}) phát hiện té ngã. Độ tin cậy: ${confidencePct}%.`,
          timestamp: timeStr,
          rawDate: now.toISOString(),
          dateGroup: 'Hôm nay',
          isRead: status !== 'pending',
          priority: 'urgent',
          relatedEventId: alertKey,
        });

        const isRecent = Date.now() - now.getTime() < 5 * 60 * 1000;
        const isNewUnseen = !seenAlerts.current.has(alertKey);
        seenAlerts.current.add(alertKey);
        if (isNewUnseen && status === 'pending' && (!initialSync || isRecent)) {
          newlyTriggered.push({ key: alertKey, alert, roomName, confidencePct });
        }
      }

      initialSync = false;

      if (incomingEvents.length > 0) {
        setEvents((prev) => {
          const incomingMap = new Map(incomingEvents.map((e) => [e.id, e]));
          const preserved = prev.filter((e) => !incomingMap.has(e.id));
          return [...incomingEvents, ...preserved].sort(
            (a, b) => new Date(b.rawDate).getTime() - new Date(a.rawDate).getTime()
          );
        });

        setNotifications((prev) => {
          const prevReadMap = new Map(prev.map((n) => [n.id, n.isRead]));
          const mergedIncoming = incomingNotifs.map((n) => ({
            ...n,
            isRead: n.isRead || Boolean(prevReadMap.get(n.id)),
          }));
          const incomingIds = new Set(mergedIncoming.map((n) => n.id));
          const preserved = prev.filter((n) => !incomingIds.has(n.id));
          return [...mergedIncoming, ...preserved].sort(
            (a, b) => (b.rawDate ? new Date(b.rawDate).getTime() : 0) - (a.rawDate ? new Date(a.rawDate).getTime() : 0)
          );
        });
      }

      const newest = newlyTriggered[0];
      if (newest) {
        const targetCameraId = extractAlertCameraId({ cameraId: newest.alert.camera_id }) || 'CAM-01';
        setActiveRealtimeAlertKey(newest.key);
        startContinuousFallVibration();
        void showFallLocalNotification({
          title: '🚨 CẢNH BÁO TÉ NGÃ KHẨN CẤP!',
          body: `Camera ${targetCameraId} (${newest.roomName}) phát hiện té ngã (${newest.confidencePct}%). Kiểm tra ngay!`,
          eventId: newest.key,
          cameraId: targetCameraId,
        });
        Alert.alert(
          '🚨 CẢNH BÁO TÉ NGÃ TỪ AI CAMERA!',
          `Camera ${targetCameraId} (${newest.roomName}) phát hiện té ngã.\nĐộ tin cậy: ${newest.confidencePct}%\nHãy kiểm tra ngay!`,
          [
            {
              text: 'Tôi an toàn',
              style: 'cancel',
              onPress: () => verifyEvent(newest.key, true),
            },
            {
              text: 'Xem camera ngay',
              onPress: () => {
                stopFallVibration();
                router.push({ pathname: '/camera/[cameraId]', params: { cameraId: targetCameraId } });
              },
            },
            {
              text: 'Gọi người thân',
              style: 'destructive',
              onPress: () => {
                stopFallVibration();
                triggerEmergencyCall();
              },
            },
          ]
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [isAuthenticated, triggerEmergencyCall, verifyEvent]);

  // Đăng nhập người dùng thực tế
  const loginUser = async (email: string, pass: string): Promise<UserProfile> => {
    const loggedIn = await firebaseService.login(email, pass);
    const personal = await profileStorage.load(loggedIn.id);
    const restored = personal ? { ...loggedIn, ...personal } : loggedIn;
    const activity = await activityStorage.load(loggedIn.id);
    setEvents(activity.events);
    setNotifications(activity.notifications);
    seenAlerts.current = new Set(activity.events.map(event => event.id));
    setUser(restored);
    setIsAuthenticated(true);
    console.log('[APP] Đăng nhập thành công user thật:', loggedIn.name, loggedIn.email);
    return restored;
  };

  const updatePersonalProfile = async (profile: EditableProfile) => {
    if (!isAuthenticated) throw new Error('Vui lòng đăng nhập lại.');
    const uid = user.id;
    const saved = await profileStorage.save(uid, profile);
    setUser(current => current.id === uid ? { ...current, ...saved } : current);
  };

  // Đăng ký người dùng
  const registerUser = async (
    name: string,
    phone: string,
    email: string,
    pass: string
  ): Promise<UserProfile> => {
    const registered = await firebaseService.register(email, pass, name, phone);
    setRegisteredEmailHint(registered.email);
    console.log('[APP] Đăng ký thành công user thật:', registered.name, registered.email);
    return registered;
  };

  // Đăng xuất
  const logoutUser = async () => {
    stopFallVibration();
    await activityStorage.save(user.id, { events, notifications });
    await firebaseService.logout();
    setIsAuthenticated(false);
    setUser(mockUser);
    setCameras([]);
    setActiveCamera(null);
    setEvents([]);
    setNotifications([]);

    setActiveRealtimeAlertKey(null);
    setShowCallModal(false);
    seenAlerts.current.clear();
    setRegisteredEmailHint(null);
  };

  // Thêm người liên hệ khẩn cấp
  const addEmergencyContact = (
    name: string,
    relationship: string,
    phone: string,
    isPrimary: boolean = false
  ) => {
    const newContact: EmergencyContact = {
      id: `ct_${Date.now()}`,
      name: name.trim(),
      relationship: relationship.trim() || 'Người thân',
      phone: phone.trim(),
      isPrimary: isPrimary || user.emergencyContacts.length === 0,
    };

    const updatedContacts = newContact.isPrimary
      ? [newContact, ...user.emergencyContacts.map((c) => ({ ...c, isPrimary: false }))]
      : [...user.emergencyContacts, newContact];

    const updatedUser = {
      ...user,
      emergencyContacts: updatedContacts,
    };

    setUser(updatedUser);
    authStorage.saveCurrentUser(updatedUser);
    if (user.email) {
      authStorage.updateAccountContacts(user.email, updatedContacts);
    }
    if (user.id) {
      firebaseService.saveEmergencyContacts(user.id, updatedContacts).catch(() => {});
    }
  };

  // Xóa người liên hệ khẩn cấp
  const deleteEmergencyContact = (contactId: string) => {
    const updatedContacts = user.emergencyContacts.filter((c) => c.id !== contactId);
    if (updatedContacts.length > 0 && !updatedContacts.some((c) => c.isPrimary)) {
      updatedContacts[0].isPrimary = true;
    }
    const updatedUser = {
      ...user,
      emergencyContacts: updatedContacts,
    };
    setUser(updatedUser);
    authStorage.saveCurrentUser(updatedUser);
    if (user.email) {
      authStorage.updateAccountContacts(user.email, updatedContacts);
    }
    if (user.id) {
      firebaseService.saveEmergencyContacts(user.id, updatedContacts).catch(() => {});
    }
  };

  // Đặt người liên hệ ưu tiên
  const setPrimaryEmergencyContact = (contactId: string) => {
    const updatedContacts = user.emergencyContacts.map((c) => ({
      ...c,
      isPrimary: c.id === contactId,
    }));
    const updatedUser = {
      ...user,
      emergencyContacts: updatedContacts,
    };
    setUser(updatedUser);
    authStorage.saveCurrentUser(updatedUser);
    if (user.email) {
      authStorage.updateAccountContacts(user.email, updatedContacts);
    }
    if (user.id) {
      firebaseService.saveEmergencyContacts(user.id, updatedContacts).catch(() => {});
    }
  };

  // Gọi trực tiếp đến số người liên hệ qua ứng dụng điện thoại của máy
  const callContact = async (contact: EmergencyContact) => {
    setShowCallModal(false);
    const cleanPhone = contact.phone.replace(/[^0-9+*#]/g, '');
    const url = `tel:${cleanPhone}`;

    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        await Linking.openURL(url);
      }
    } catch (e: any) {
      console.log('[CALL] Không thể mở trình gọi điện thoại:', e);
      Alert.alert(
        'Cuộc gọi khẩn cấp',
        `Đang gọi tới:\n${contact.name} (${contact.relationship})\nSố điện thoại: ${contact.phone}`,
        [{ text: 'Đã hiểu' }]
      );
    }
  };

  // Mở modal gọi người thân hiển thị danh sách người và số điện thoại

  const toggleSimulateFall = () => {
    if (isSimulatingFall) {
      Alert.alert('Cảnh báo đang chờ xử lý', 'Mở Lịch sử để xác nhận tình trạng trước khi thử lại.');
      return;
    }
    const now = new Date();
    const id = `demo_${now.getTime()}`;
    const room = activeCamera?.room || 'Phòng thử nghiệm';
    const timestamp = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setEvents(prev => [{ id, type: 'suspect_fall', title: 'Thử nghiệm cảnh báo té ngã', location: room, room, timestamp, rawDate: now.toISOString(), dateGroup: 'Hôm nay', status: 'pending', statusLabel: 'Chờ xác nhận', confidencePercent: 98, notes: 'Dữ liệu mô phỏng trên thiết bị, không phải phát hiện thực tế.' }, ...prev]);
    setNotifications(prev => [{ id: `notif_${id}`, type: 'system', title: 'Thử nghiệm cảnh báo', description: `Cảnh báo mô phỏng tại ${room}. Không gửi thông báo khẩn tới người thân.`, timestamp, rawDate: now.toISOString(), dateGroup: 'Hôm nay', isRead: false, priority: 'normal', relatedEventId: id }, ...prev]);
    Alert.alert('Đã tạo cảnh báo thử', 'Mở Lịch sử để thử xác nhận an toàn. Cảnh báo này chỉ lưu trên thiết bị.');
  };

  const markAllNotificationsAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const markNotificationAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const pairDevice = (deviceId: string) => {
    setScannedDevices((prev) =>
      prev.map((d) => (d.id === deviceId ? { ...d, isPaired: true, statusText: 'Đã ghép đôi' } : d))
    );
  };

  // Kết nối Camera Raspberry Pi thật (qua Wi-Fi / IP LAN / Stream)
  const connectRaspberryCamera = async (params: AddCameraParams): Promise<CameraDevice> => {
    const camId = params.id.trim() || `CAM-${String(cameras.length + 1).padStart(2, '0')}`;
    const cleanIp = params.ipAddress.trim() || '192.168.1.15';
    const port = params.port || 5000;
    const defaultStream = `http://${cleanIp}:${port}/video_feed`;

    const newCam: CameraDevice = {
      id: camId,
      name: params.name.trim() || 'Raspberry Pi 4 AI',
      room: params.room.trim() || 'Phòng khách',
      model: params.model || 'Raspberry Pi 4 Model B',
      resolution: params.resolution || '1080P Full HD (30fps)',
      fps: 30,
      bitrate: '2.5 MB/s',
      status: 'online',
      ipAddress: cleanIp,
      tailscaleIp: params.tailscaleIp?.trim() || '',
      connectionMode: params.connectionMode || 'lan',
      port: port,
      streamUrl: params.streamUrl?.trim() || defaultStream,
      wifiSsid: params.wifiSsid || 'Wi-Fi 2.4GHz',
      aiDetectionEnabled: true,
      lastActive: 'Vừa xong',
    };

    // 1. Lưu Local AsyncStorage để offline vẫn còn
    const updatedList = await cameraStorage.upsertCamera(newCam);
    setCameras(updatedList);
    setActiveCamera(newCam);

    // 2. Lưu lên Firebase (Firestore & Realtime Database)
    firebaseService.addCamera(newCam).catch(() => {});

    // 3. Tạo thông báo trong app
    const newNotif: AppNotification = {
      id: `notif_${Date.now()}`,
      type: 'camera',
      title: 'Đã kết nối Raspberry Pi AI',
      description: `${newCam.name} (${newCam.id}) đã kết nối tại IP ${newCam.ipAddress}:${newCam.port} và sẵn sàng nhận diện té ngã.`,
      timestamp: 'Vừa xong',
      rawDate: new Date().toISOString(),
      dateGroup: 'Hôm nay',
      isRead: false,
      priority: 'normal',
    };
    setNotifications((prev) => [newNotif, ...prev]);

    return newCam;
  };

  const updateCameraDevice = async (
    oldId: string,
    updatedCamera: CameraDevice
  ): Promise<CameraDevice> => {
    // Nếu mã ID camera thay đổi, xóa bản ghi cũ trước
    if (oldId !== updatedCamera.id) {
      await cameraStorage.deleteCamera(oldId);
      firebaseService.deleteCamera(oldId).catch(() => {});
    }

    const updatedList = await cameraStorage.upsertCamera(updatedCamera);
    setCameras(updatedList);

    if (activeCamera?.id === oldId || activeCamera?.id === updatedCamera.id) {
      setActiveCamera(updatedCamera);
    }

    firebaseService.addCamera(updatedCamera).catch(() => {});
    return updatedCamera;
  };

  const deleteCameraDevice = async (cameraId: string) => {
    const updated = await cameraStorage.deleteCamera(cameraId);
    setCameras(updated);
    if (activeCamera?.id === cameraId) {
      setActiveCamera(updated.length > 0 ? updated[0] : null);
    }
    firebaseService.deleteCamera(cameraId).catch(() => {});
  };

  const connectWifiCamera = (deviceName: string, wifiSsid: string) => {
    connectRaspberryCamera({
      id: `CAM-${String(cameras.length + 1).padStart(2, '0')}`,
      name: deviceName || 'Raspberry Pi 4 AI',
      room: 'Phòng khách',
      ipAddress: `192.168.1.${50 + cameras.length}`,
      wifiSsid: wifiSsid || 'Wi-Fi 2.4GHz',
    });
  };


  return (
    <AppContext.Provider
      value={{
        user,
        updatePersonalProfile,
        isAuthenticated,
        cameras,
        activeCamera,
        setActiveCamera,
        events,
        notifications,
        scannedDevices,
        setScannedDevices,
        unreadNotificationsCount,
        isSimulatingFall,
        activeRealtimeAlertKey,
        registeredEmailHint,
        setRegisteredEmailHint,
        showCallModal,
        setShowCallModal,
        loginUser,
        registerUser,
        logoutUser,
        addEmergencyContact,
        deleteEmergencyContact,
        setPrimaryEmergencyContact,
        callContact,
        toggleSimulateFall,
        markAllNotificationsAsRead,
        markNotificationAsRead,
        pairDevice,
        connectWifiCamera,
        connectRaspberryCamera,
        updateCameraDevice,
        deleteCameraDevice,
        triggerEmergencyCall,
        verifyEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
