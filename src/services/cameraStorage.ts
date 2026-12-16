import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraDevice } from '../types';

const CAMERAS_STORAGE_KEY = '@fallguard_saved_cameras';

export const cameraStorage = {
  // Lấy danh sách camera đã lưu từ AsyncStorage
  async getSavedCameras(): Promise<CameraDevice[]> {
    try {
      const data = await AsyncStorage.getItem(CAMERAS_STORAGE_KEY);
      if (!data) return [];
      return JSON.parse(data);
    } catch (e) {
      console.warn('[CAMERA STORAGE] Lỗi đọc camera lưu trữ:', e);
      return [];
    }
  },

  // Lưu danh sách camera
  async saveCameras(cameras: CameraDevice[]): Promise<void> {
    try {
      await AsyncStorage.setItem(CAMERAS_STORAGE_KEY, JSON.stringify(cameras));
    } catch (e) {
      console.warn('[CAMERA STORAGE] Lỗi ghi camera lưu trữ:', e);
    }
  },

  // Thêm mới hoặc cập nhật một camera
  async upsertCamera(camera: CameraDevice): Promise<CameraDevice[]> {
    const list = await this.getSavedCameras();
    const index = list.findIndex((c) => c.id === camera.id);
    let updated: CameraDevice[];
    if (index >= 0) {
      updated = [...list];
      updated[index] = camera;
    } else {
      updated = [camera, ...list];
    }
    await this.saveCameras(updated);
    return updated;
  },

  // Xóa camera
  async deleteCamera(id: string): Promise<CameraDevice[]> {
    const list = await this.getSavedCameras();
    const updated = list.filter((c) => c.id !== id);
    await this.saveCameras(updated);
    return updated;
  },
};

