import {
  UserProfile,
  CameraDevice,
  AlertEvent,
  AppNotification,
  ScannedDevice,
} from '../types';

export const mockUser: UserProfile = {
  id: '',
  name: '',
  email: '',
  phone: '',
  role: 'Chủ hộ gia đình',
  emergencyContacts: [],
};

export const mockCameras: CameraDevice[] = [];
export const mockEvents: AlertEvent[] = [];
export const mockNotifications: AppNotification[] = [];
export const mockScannedDevices: ScannedDevice[] = [];
