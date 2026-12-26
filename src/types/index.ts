export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  role: string;
  emergencyContacts: EmergencyContact[];
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  isPrimary: boolean;
}

export interface CameraDevice {
  id: string;
  name: string;
  room: string;
  model: string;
  resolution: string;
  fps: number;
  bitrate: string;
  status: 'online' | 'offline' | 'connecting';
  ipAddress: string; // IP mạng nội bộ (LAN)
  tailscaleIp?: string; // IP Tailscale để xem từ xa qua 4G/5G
  connectionMode?: 'lan' | 'tailscale' | 'auto'; // Chế độ kết nối đang chọn
  port?: number;
  streamUrl?: string; // URL đầy đủ: http://<ip>:<port>/stream hoặc /video_feed
  wifiSsid: string;
  aiDetectionEnabled: boolean;
  batteryLevel?: number;
  lastActive: string;
}

export type EventStatus = 'confirmed_safe' | 'false_alarm' | 'pending' | 'in_progress';
export type EventType = 'fall' | 'suspect_fall' | 'system' | 'recovery';

export interface AlertEvent {
  id: string;
  cameraId?: string;
  type: EventType;
  title: string;
  location: string;
  room: string;
  timestamp: string;
  rawDate: string; // ISO String
  dateGroup: string;
  status: EventStatus;
  statusLabel: string;
  confidencePercent: number;
  clipDurationSeconds?: number;
  notes?: string;
}

export interface AppNotification {
  id: string;
  type: 'camera' | 'fall_alert' | 'system' | 'device';
  title: string;
  description: string;
  timestamp: string;
  rawDate?: string;
  dateGroup: string;
  isRead: boolean;
  priority: 'normal' | 'high' | 'urgent';
  relatedEventId?: string;
}

export interface ScannedDevice {
  id: string;
  name: string;
  model: string;
  macAddress: string;
  signalStrength: 'strong' | 'medium' | 'weak';
  statusText: string;
  isPaired: boolean;
}

