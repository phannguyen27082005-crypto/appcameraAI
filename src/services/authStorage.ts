import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, EmergencyContact } from '../types';

export interface RegisteredAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  createdAt: string;
  emergencyContacts?: EmergencyContact[];
}

const USERS_STORAGE_KEY = 'fallguard_registered_users';
const CURRENT_USER_KEY = 'fallguard_current_user';

export const authStorage = {
  // Lấy toàn bộ danh sách tài khoản đã đăng ký hợp lệ
  async getRegisteredAccounts(): Promise<RegisteredAccount[]> {
    try {
      const data = await AsyncStorage.getItem(USERS_STORAGE_KEY);
      if (!data) {
        return [];
      }
      return JSON.parse(data);
    } catch {
      return [];
    }
  },

  // Đăng ký tài khoản mới và lưu trữ vào danh sách hợp lệ
  async registerAccount(
    name: string,
    phone: string,
    email: string,
    password: string,
    customId?: string
  ): Promise<RegisteredAccount> {
    const accounts = await this.getRegisteredAccounts();
    const cleanEmail = email.trim().toLowerCase();

    // Kiểm tra trùng lặp email
    const existing = accounts.find((a) => a.email.toLowerCase() === cleanEmail);
    if (existing) {
      throw new Error('Email này đã được đăng ký. Vui lòng dùng email khác hoặc đăng nhập.');
    }

    const newAccount: RegisteredAccount = {
      id: customId || `usr_${Date.now()}`,
      name: name.trim(),
      email: cleanEmail,
      phone: phone.trim(),
      password: password,
      createdAt: new Date().toISOString(),
      emergencyContacts: [],
    };

    const updated = [newAccount, ...accounts];
    await AsyncStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(updated));
    console.log('[AUTH STORAGE] Đã lưu tài khoản hợp lệ mới:', newAccount.email, newAccount.name);
    return newAccount;
  },

  // Cập nhật danh sách người liên hệ khẩn cấp vào tài khoản đã đăng ký
  async updateAccountContacts(emailOrId: string, contacts: EmergencyContact[]): Promise<void> {
    try {
      const accounts = await this.getRegisteredAccounts();
      const cleanKey = emailOrId.trim().toLowerCase();
      const updated = accounts.map((acc) => {
        if (acc.email.toLowerCase() === cleanKey || acc.id === emailOrId) {
          return { ...acc, emergencyContacts: contacts };
        }
        return acc;
      });
      await AsyncStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(updated));
      console.log(`[AUTH STORAGE] Đã lưu ${contacts.length} người liên hệ cho tài khoản ${emailOrId}`);
    } catch (e) {
      console.warn('[AUTH STORAGE] Lỗi lưu người liên hệ vào tài khoản:', e);
    }
  },

  // Lấy danh sách người liên hệ của một tài khoản theo email hoặc ID
  async getAccountContacts(emailOrId: string): Promise<EmergencyContact[]> {
    try {
      const accounts = await this.getRegisteredAccounts();
      const cleanKey = emailOrId.trim().toLowerCase();
      const acc = accounts.find((a) => a.email.toLowerCase() === cleanKey || a.id === emailOrId);
      return acc?.emergencyContacts || [];
    } catch {
      return [];
    }
  },

  // Xác thực đăng nhập nghiêm ngặt (CHỈ tài khoản đã đăng ký và đúng mật khẩu mới được vào)
  async authenticateUser(email: string, password: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    const accounts = await this.getRegisteredAccounts();

    // 1. Tìm tài khoản trong danh sách đã đăng ký
    const account = accounts.find((a) => a.email.toLowerCase() === cleanEmail);

    if (!account) {
      throw new Error(
        'Tài khoản không tồn tại. Vui lòng kiểm tra lại email hoặc bấm Đăng ký tài khoản mới.'
      );
    }

    // 2. Kiểm tra mật khẩu chính xác
    if (account.password !== password) {
      throw new Error('Mật khẩu không chính xác. Vui lòng kiểm tra lại.');
    }

    // 3. Trả về đúng thông tin của tài khoản đã đăng ký (KÈM NGƯỜI LIÊN HỆ ĐÃ LƯU)
    const userProfile: UserProfile = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      role: 'Chủ hộ gia đình',
      emergencyContacts: account.emergencyContacts || [],
    };

    await this.saveCurrentUser(userProfile);
    return userProfile;
  },

  // Lưu phiên đăng nhập
  async saveCurrentUser(user: UserProfile): Promise<void> {
    try {
      await AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
    } catch {}
  },

  // Lấy phiên đăng nhập hiện tại
  async getCurrentUser(): Promise<UserProfile | null> {
    try {
      const data = await AsyncStorage.getItem(CURRENT_USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  // Đăng xuất
  async clearCurrentUser(): Promise<void> {
    try {
      await AsyncStorage.removeItem(CURRENT_USER_KEY);
    } catch {}
  },

  // Xóa toàn bộ dữ liệu tài khoản cũ để sẵn sàng thêm dữ liệu thật
  async clearAllAccounts(): Promise<void> {
    try {
      await AsyncStorage.removeItem(USERS_STORAGE_KEY);
      await AsyncStorage.removeItem(CURRENT_USER_KEY);
    } catch {}
  },
};
