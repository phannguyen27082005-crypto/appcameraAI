import AsyncStorage from '@react-native-async-storage/async-storage';

export interface EditableProfile { name: string; phone: string }
export function validateProfile(input: EditableProfile): EditableProfile {
  const name = input.name.trim();
  const phone = input.phone.trim().replace(/[\s().-]/g, '');
  if (!name || name.length > 100) throw new Error('Họ tên cần từ 1 đến 100 ký tự.');
  if (phone && !/^\+?\d{8,15}$/.test(phone)) throw new Error('Số điện thoại cần từ 8 đến 15 chữ số, có thể bắt đầu bằng +.');
  return { name, phone };
}
const key = (uid: string) => `fallguard_profile_v1_${uid}`;
export const profileStorage = {
  async load(uid: string): Promise<EditableProfile | null> {
    try {
      const raw = await AsyncStorage.getItem(key(uid));
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (typeof data.name !== 'string' || typeof data.phone !== 'string') return null;
      return validateProfile(data);
    } catch { return null; }
  },
  async save(uid: string, profile: EditableProfile): Promise<EditableProfile> {
    if (!uid) throw new Error('Vui lòng đăng nhập lại.');
    const data = validateProfile(profile);
    await AsyncStorage.setItem(key(uid), JSON.stringify(data));
    return data;
  },
};
