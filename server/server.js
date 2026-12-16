const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// In-Memory Database initialized with mock data
let userProfile = {
  id: 'usr_001',
  name: 'Nguyễn Minh Anh',
  email: 'minhanh@gmail.com',
  phone: '0912 345 678',
  role: 'Chủ hộ gia đình',
  emergencyContacts: [
    {
      id: 'ct_1',
      name: 'Nguyễn Thị Mai',
      relationship: 'Con gái trưởng',
      phone: '0987 654 321',
      isPrimary: true,
    },
    {
      id: 'ct_2',
      name: 'BS. Lê Hữu Phước',
      relationship: 'Bác sĩ gia đình',
      phone: '0903 115 115',
      isPrimary: false,
    },
    {
      id: 'ct_3',
      name: 'Tổng đài Cấp cứu',
      relationship: 'Y tế khẩn cấp',
      phone: '115',
      isPrimary: false,
    },
  ],
};

let cameras = [
  {
    id: 'CAM-01',
    name: 'Camera phòng khách',
    room: 'Phòng khách',
    model: 'FallGuard AI Pro',
    resolution: '1080P Full HD',
    fps: 25,
    bitrate: '1.2 MB/s',
    status: 'online',
    ipAddress: '192.168.1.45',
    wifiSsid: 'GiaDinh_2.4G',
    aiDetectionEnabled: true,
    lastActive: 'Vừa xong',
  },
  {
    id: 'CAM-02',
    name: 'Camera phòng ngủ ông bà',
    room: 'Phòng ngủ ông bà',
    model: 'FallGuard CAM 02',
    resolution: '1080P Full HD',
    fps: 25,
    bitrate: '0.9 MB/s',
    status: 'online',
    ipAddress: '192.168.1.46',
    wifiSsid: 'GiaDinh_2.4G',
    aiDetectionEnabled: true,
    lastActive: 'Vừa xong',
  },
  {
    id: 'CAM-03',
    name: 'Camera hành lang tầng 1',
    room: 'Hành lang',
    model: 'FallGuard CAM 03',
    resolution: '720P HD',
    fps: 20,
    bitrate: '0.6 MB/s',
    status: 'online',
    ipAddress: '192.168.1.47',
    wifiSsid: 'GiaDinh_2.4G',
    aiDetectionEnabled: true,
    lastActive: '1 phút trước',
  },
];

let events = [
  {
    id: 'evt_001',
    type: 'suspect_fall',
    title: 'Nghi ngờ té ngã',
    location: 'Phòng khách',
    room: 'Phòng khách',
    timestamp: '08:32 · Hôm nay',
    rawDate: new Date().toISOString(),
    dateGroup: 'Hôm nay, 24/11',
    status: 'confirmed_safe',
    statusLabel: 'Đã xác nhận an toàn',
    confidencePercent: 98,
    clipDurationSeconds: 15,
  },
  {
    id: 'evt_002',
    type: 'suspect_fall',
    title: 'Nghi ngờ té ngã',
    location: 'Phòng khách',
    room: 'Phòng khách',
    timestamp: '23/11 · 17:15',
    rawDate: new Date(Date.now() - 86400000).toISOString(),
    dateGroup: 'Trước đó',
    status: 'false_alarm',
    statusLabel: 'Cảnh báo nhầm',
    confidencePercent: 74,
    clipDurationSeconds: 12,
  },
  {
    id: 'evt_003',
    type: 'suspect_fall',
    title: 'Nghi ngờ té ngã',
    location: 'Phòng khách',
    room: 'Phòng khách',
    timestamp: '22/11 · 10:05',
    rawDate: new Date(Date.now() - 172800000).toISOString(),
    dateGroup: 'Trước đó',
    status: 'confirmed_safe',
    statusLabel: 'Đã xác nhận an toàn',
    confidencePercent: 91,
    clipDurationSeconds: 20,
  },
];

let notifications = [
  {
    id: 'notif_001',
    type: 'camera',
    title: 'Camera đang hoạt động',
    description: 'Phòng khách đã kết nối ổn định, đang giám sát hỗ trợ hộ gia đình.',
    timestamp: '09:15 · Hệ thống',
    dateGroup: 'Hôm nay',
    isRead: false,
    priority: 'normal',
  },
  {
    id: 'notif_002',
    type: 'fall_alert',
    title: 'Đã xác nhận an toàn',
    description: 'Sự kiện nghi té ngã lúc 08:32 đã được xác nhận. Người thân của bạn an toàn.',
    timestamp: '08:35 · Cảnh báo té ngã',
    dateGroup: 'Hôm nay',
    isRead: false,
    priority: 'high',
    relatedEventId: 'evt_001',
  },
  {
    id: 'notif_003',
    type: 'device',
    title: 'Kết nối đã được khôi phục',
    description: 'Camera phòng khách đã trực tuyến trở lại sau khi mất kết nối Wi-Fi.',
    timestamp: '16:42 · Thiết bị',
    dateGroup: 'Hôm qua, 23/11',
    isRead: true,
    priority: 'normal',
  },
];

let scannedDevices = [
  {
    id: 'dev_cam_02',
    name: 'FallGuard CAM 02',
    model: 'FG-C200-PRO',
    macAddress: '34:AB:95:C1:24:E1',
    signalStrength: 'strong',
    statusText: 'Tín hiệu mạnh · Sẵn sàng ghép đôi',
    isPaired: false,
  },
  {
    id: 'dev_cam_03',
    name: 'FallGuard CAM 03',
    model: 'FG-C200-LITE',
    macAddress: '34:AB:95:C1:88:F2',
    signalStrength: 'medium',
    statusText: 'Tín hiệu trung bình',
    isPaired: false,
  },
];

// Routes
app.get('/health', (req, res) => {
  res.json({
    status: 'online',
    appName: 'FallGuard API Server',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Auth
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email là bắt buộc' });
  }
  return res.json({
    success: true,
    token: 'jwt_mock_token_fallguard_12345',
    user: userProfile,
  });
});

app.get('/api/auth/profile', (req, res) => {
  res.json({ user: userProfile });
});

app.put('/api/auth/profile', (req, res) => {
  userProfile = { ...userProfile, ...req.body };
  res.json({ success: true, user: userProfile });
});

// Cameras
app.get('/api/cameras', (req, res) => {
  res.json({ cameras });
});

app.get('/api/cameras/:id', (req, res) => {
  const cam = cameras.find((c) => c.id === req.params.id);
  if (!cam) return res.status(404).json({ error: 'Không tìm thấy camera' });
  res.json({ camera: cam });
});

// Events
app.get('/api/events', (req, res) => {
  const filter = req.query.filter; // all, fall, system
  let result = events;
  if (filter === 'fall') {
    result = events.filter((e) => e.type === 'suspect_fall' || e.type === 'fall');
  } else if (filter === 'system') {
    result = events.filter((e) => e.type === 'system' || e.type === 'recovery');
  }

  const suspectFalls = events.filter((e) => e.type === 'suspect_fall' || e.type === 'fall').length;
  const pendingCount = events.filter((e) => e.status === 'pending').length;

  res.json({
    events: result,
    metrics: {
      totalSuspectFalls: suspectFalls,
      pendingCount: pendingCount,
    },
  });
});

// AI Fall Event Simulation Endpoint
app.post('/api/events/simulate-fall', (req, res) => {
  const { room = 'Phòng khách' } = req.body;
  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} · Vừa xong`;

  const newEvent = {
    id: `evt_${Date.now()}`,
    type: 'fall',
    title: 'Phát hiện nghi ngờ té ngã!',
    location: room,
    room: room,
    timestamp: timeStr,
    rawDate: now.toISOString(),
    dateGroup: 'Hôm nay, 24/11',
    status: 'pending',
    statusLabel: 'Chờ xác nhận',
    confidencePercent: 96,
    clipDurationSeconds: 10,
  };

  events.unshift(newEvent);

  const newNotification = {
    id: `notif_${Date.now()}`,
    type: 'fall_alert',
    title: 'CẢNH BÁO: Nghi ngờ té ngã!',
    description: `AI phát hiện dáng đi bất thường hoặc té ngã tại ${room}. Vui lòng kiểm tra ngay.`,
    timestamp: timeStr,
    dateGroup: 'Hôm nay',
    isRead: false,
    priority: 'urgent',
    relatedEventId: newEvent.id,
  };

  notifications.unshift(newNotification);

  res.status(201).json({
    success: true,
    event: newEvent,
    notification: newNotification,
  });
});

// Notifications
app.get('/api/notifications', (req, res) => {
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  res.json({
    notifications,
    unreadCount,
  });
});

app.patch('/api/notifications/read-all', (req, res) => {
  notifications = notifications.map((n) => ({ ...n, isRead: true }));
  res.json({ success: true, unreadCount: 0 });
});

app.patch('/api/notifications/:id/read', (req, res) => {
  notifications = notifications.map((n) =>
    n.id === req.params.id ? { ...n, isRead: true } : n
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  res.json({ success: true, unreadCount });
});

// Device Discovery & Setup
app.get('/api/devices/nearby', (req, res) => {
  res.json({ devices: scannedDevices });
});

app.post('/api/devices/pair-bluetooth', (req, res) => {
  const { deviceId } = req.body;
  scannedDevices = scannedDevices.map((d) =>
    d.id === deviceId ? { ...d, isPaired: true } : d
  );
  res.json({ success: true, message: 'Ghép đôi Bluetooth thành công' });
});

app.post('/api/devices/connect-wifi', (req, res) => {
  const { deviceName, wifiSsid, password } = req.body;
  const newCamera = {
    id: `CAM-${String(cameras.length + 1).padStart(2, '0')}`,
    name: deviceName || 'FallGuard CAM Mới',
    room: 'Phòng mới',
    model: 'FallGuard CAM 02',
    resolution: '1080P Full HD',
    fps: 25,
    bitrate: '1.0 MB/s',
    status: 'online',
    ipAddress: '192.168.1.50',
    wifiSsid: wifiSsid || 'GiaDinh_2.4G',
    aiDetectionEnabled: true,
    lastActive: 'Vừa kết nối',
  };

  cameras.push(newCamera);
  res.status(201).json({
    success: true,
    camera: newCamera,
    message: 'Kết nối Wi-Fi thành công',
  });
});

app.listen(PORT, () => {
  console.log(`🚀 FallGuard Backend API Server running at http://localhost:${PORT}`);
});

