import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  inMemoryPersistence,
  initializeAuth,
} from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getDatabase, Database } from 'firebase/database';

// Cấu hình kết nối Firebase từ hệ thống IoT / AI Python
export const DATABASE_URL =
  'https://fall-detection-iot-1be15-default-rtdb.asia-southeast1.firebasedatabase.app';

export const OWNER_UID = 'TJ59FRLP6OalXiY7GnLCdXaqyg83';

export const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyDemoFallbackKeyForFallGuardAI2026',
  authDomain: 'fall-detection-iot-1be15.firebaseapp.com',
  databaseURL: DATABASE_URL,
  projectId: 'fall-detection-iot-1be15',
  storageBucket: 'fall-detection-iot-1be15.appspot.com',
  messagingSenderId: '109283746501',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:109283746501:web:fallguard-app',
};

// Khởi tạo Firebase App
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Khởi tạo Firebase Auth an toàn cho React Native
let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: inMemoryPersistence,
  });
} catch {
  authInstance = getAuth(app);
}
export const auth = authInstance;

// Khởi tạo Cloud Firestore Database (Lưu pushTokens người dùng)
export const db: Firestore = getFirestore(app);

// Khởi tạo Realtime Database (Lắng nghe alerts từ Python Camera AI)
export const rtdb: Database = getDatabase(app, DATABASE_URL);

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && !firebaseConfig.apiKey.includes('DemoFallback')
);
