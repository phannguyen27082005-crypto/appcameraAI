import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  ref as rtdbRef,
  push as rtdbPush,
  set as rtdbSet,
  update as rtdbUpdate,
  onValue,
  query as rtdbQuery,
  limitToLast,
} from 'firebase/database';
import { auth, db, rtdb } from '../config/firebase';
import { authStorage } from './authStorage';
import {
  UserProfile,
  CameraDevice,
  EmergencyContact,
} from '../types';

export interface PythonRealtimeAlert {
  key?: string;
  camera_id: string;
  event_type: string;
  confidence: number | null;
  status: string;
  acknowledged: boolean;
  timestamp: number | string;
}

export const firebaseService = {
  // 1a. Lắng nghe danh sách cảnh báo thời gian thực từ Python AI Backend (đồng bộ cả Lịch sử & Thông báo)
  subscribeToAlertFeed(
    onAlerts: (alerts: PythonRealtimeAlert[]) => void,
    limit: number = 50
  ): () => void {
    try {
      const alertsRef = rtdbQuery(rtdbRef(rtdb, 'alerts'), limitToLast(limit));
      const unsubscribe = onValue(
        alertsRef,
        (snapshot) => {
          if (!snapshot.exists()) {
            onAlerts([]);
            return;
          }
          const data = snapshot.val() as Record<string, Partial<PythonRealtimeAlert>>;
          const list: PythonRealtimeAlert[] = Object.entries(data)
            .filter(([, value]) => Boolean(value && typeof value === 'object'))
            .map(([key, value]) => ({
              key,
              camera_id: value.camera_id || 'CAM-01',
              event_type: value.event_type || 'fall_detected',
              confidence: typeof value.confidence === 'number' ? value.confidence : null,
              status: value.status || (value.acknowledged ? 'confirmed_safe' : 'pending'),
              acknowledged: Boolean(value.acknowledged),
              timestamp: value.timestamp ?? Date.now(),
            }))
            .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
          onAlerts(list);
        },
        (error) => {
          console.warn('[RTDB] Lỗi kết nối Realtime Database:', error.message);
        }
      );
      return unsubscribe;
    } catch (e) {
      console.warn('[RTDB] Lỗi khởi tạo subscription:', e);
      return () => {};
    }
  },

  // 1b. Lắng nghe cảnh báo mới nhất (giữ tương thích)
  subscribeToAlerts(onAlert: (alert: PythonRealtimeAlert) => void): () => void {
    return this.subscribeToAlertFeed((alerts) => {
      const latest = alerts[0];
      if (latest && !latest.acknowledged) {
        onAlert(latest);
      }
    }, 10);
  },

  // 2. Gửi cảnh báo té ngã lên Realtime Database (Đúng chuẩn format Python send_fall_alert)
  async sendFallAlert(cameraId: string, confidence: number = 0.96): Promise<string | null> {
    try {
      const alertsRef = rtdbRef(rtdb, 'alerts');
      const newAlertRef = rtdbPush(alertsRef);
      const alertData: PythonRealtimeAlert = {
        camera_id: cameraId,
        event_type: 'fall_detected',
        confidence: confidence,
        status: 'pending',
        acknowledged: false,
        timestamp: Date.now(),
      };
      await rtdbSet(newAlertRef, alertData);
      console.log('[FIREBASE RTDB] Đã lưu cảnh báo thành công:', newAlertRef.key);
      return newAlertRef.key;
    } catch (e: any) {
      console.warn('[RTDB] Lỗi lưu cảnh báo té ngã:', e.message);
      return null;
    }
  },

  // 3. Xác nhận đã xử lý cảnh báo trên Realtime Database (Cập nhật acknowledged: true)
  async acknowledgeAlert(alertKey: string, status: 'confirmed_safe' | 'false_alarm'): Promise<void> {
    try {
      const targetRef = rtdbRef(rtdb, `alerts/${alertKey}`);
      await rtdbUpdate(targetRef, {
        acknowledged: true,
        status: status,
        resolvedAt: Date.now(),
      });
      console.log('[FIREBASE RTDB] Đã cập nhật trạng thái cảnh báo:', alertKey);
    } catch (e: any) {
      console.warn('[RTDB] Lỗi xác nhận cảnh báo:', e.message);
      throw e;
    }
  },

  // 4. Đăng ký FCM Push Token cho thiết bị vào Firestore: users/{uid}/pushTokens
  async registerPushToken(token: string): Promise<boolean> {
    try {
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('Cần đăng nhập Firebase trước khi đăng ký nhận thông báo.');
      const tokenDocRef = doc(db, 'users', uid, 'pushTokens', token);
      await setDoc(tokenDocRef, {
        token: token,
        platform: 'react-native-expo',
        device: 'Mobile App',
        updatedAt: serverTimestamp(),
      });
      console.log(`[FCM] Đã lưu push token cho user ${uid}`);
      return true;
    } catch (e: any) {
      console.warn('[FCM] Lỗi lưu push token:', e.message);
      return false;
    }
  },

  // 5. Quản lý người liên hệ khẩn cấp trên Firestore
  async saveEmergencyContacts(uid: string, contacts: EmergencyContact[]): Promise<void> {
    try {
      const userRef = doc(db, 'users', uid);
      await setDoc(userRef, { emergencyContacts: contacts, updatedAt: serverTimestamp() }, { merge: true });
      console.log(`[FIRESTORE] Đã lưu ${contacts.length} người liên hệ cho user ${uid}`);
    } catch (e: any) {
      console.warn('[FIRESTORE] Lỗi lưu người liên hệ khẩn cấp:', e.message);
    }
  },

  async getEmergencyContacts(uid: string): Promise<EmergencyContact[]> {
    try {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data();
        return (data.emergencyContacts as EmergencyContact[]) || [];
      }
    } catch (e: any) {
      console.warn('[FIRESTORE] Lỗi đọc người liên hệ:', e.message);
    }
    return [];
  },

  // 6. Xác thực tài khoản (Firebase Auth & Local User Registry)
  async login(email: string, pass: string): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      const uid = cred.user.uid;

      // 1. Đọc danh bạ khẩn cấp từ Firestore
      let contacts = await this.getEmergencyContacts(uid);

      // 2. Nếu Firestore chưa có, fallback đọc từ AuthStorage địa phương
      if (contacts.length === 0) {
        contacts = await authStorage.getAccountContacts(cleanEmail);
        if (contacts.length > 0) {
          // Đồng bộ ngược lên Firestore
          this.saveEmergencyContacts(uid, contacts).catch(() => {});
        }
      }

      const userProfile: UserProfile = {
        id: uid,
        name: cred.user.displayName || cleanEmail.split('@')[0],
        email: cred.user.email || cleanEmail,
        phone: '',
        role: 'Người dùng',
        emergencyContacts: contacts,
      };
      await authStorage.saveCurrentUser(userProfile);
      return userProfile;
    } catch (error: any) {
      throw error;
    }
  },

  async register(
    email: string,
    pass: string,
    name: string,
    phone: string = ''
  ): Promise<UserProfile> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    // 1. Lưu tài khoản vào AuthStorage


    // 2. Thử tạo tài khoản trên Firebase Auth nếu online
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
    const firebaseUid = cred.user.uid;
    try {
      if (cred.user) {

        await updateProfile(cred.user, { displayName: cleanName });

        // Tạo document ban đầu trong collection 'users'
        await setDoc(doc(db, 'users', firebaseUid), {
          name: cleanName,
          email: cleanEmail,
          phone: phone,
          role: 'Người dùng',
          emergencyContacts: [],
          createdAt: serverTimestamp(),
        });
      }
    } catch (e: any) {
      console.log('[AUTH] Firebase register note:', e.message);
    }

    return {
      id: firebaseUid,
      name: cleanName,
      email: cleanEmail,
      phone: phone,
      role: 'Người dùng',
      emergencyContacts: [],
    };
  },

  async logout(): Promise<void> {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('SignOut error:', e);
    }
    await authStorage.clearCurrentUser();
  },

  // 6. Camera Firestore & Realtime Database sync
  async getCameras(): Promise<CameraDevice[]> {
    try {
      const snap = await getDocs(collection(db, 'cameras'));
      if (!snap.empty) {
        return snap.docs.map((d) => d.data() as CameraDevice);
      }
    } catch (e: any) {
      console.warn('[FIRESTORE] Lỗi đọc camera:', e.message);
    }

    // Fallback: Thử đọc từ Realtime Database node "cameras"
    try {
      const { get } = await import('firebase/database');
      const rtdbSnap = await get(rtdbRef(rtdb, 'cameras'));
      if (rtdbSnap.exists()) {
        const val = rtdbSnap.val();
        return Object.values(val) as CameraDevice[];
      }
    } catch (e: any) {
      console.warn('[RTDB] Lỗi đọc camera:', e.message);
    }

    return [];
  },

  async addCamera(camera: CameraDevice): Promise<void> {
    // 1. Lưu lên Firestore
    try {
      await setDoc(doc(db, 'cameras', camera.id), camera);
      console.log('[FIRESTORE] Đã lưu camera:', camera.id);
    } catch (e: any) {
      console.warn('[FIRESTORE] Lỗi lưu camera:', e.message);
    }

    // 2. Lưu lên Realtime Database (node "cameras") để đồng bộ trực tiếp với Raspberry Pi
    try {
      const camRef = rtdbRef(rtdb, `cameras/${camera.id}`);
      await rtdbSet(camRef, {
        ...camera,
        updatedAt: Date.now(),
      });
      console.log('[RTDB] Đã đồng bộ camera lên Realtime Database:', camera.id);
    } catch (e: any) {
      console.warn('[RTDB] Lỗi đồng bộ camera:', e.message);
    }
  },

  async deleteCamera(cameraId: string): Promise<void> {
    try {
      const { deleteDoc } = await import('firebase/firestore');
      await deleteDoc(doc(db, 'cameras', cameraId));
    } catch {}

    try {
      const { remove } = await import('firebase/database');
      await remove(rtdbRef(rtdb, `cameras/${cameraId}`));
    } catch {}
  },
};
