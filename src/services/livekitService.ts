import { auth } from '../config/firebase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { expectedRoomForCamera } from '../utils/cameraPlayback';

export const livekitApiUrl = (process.env.EXPO_PUBLIC_LIVEKIT_API_URL || '').replace(/\/+$/, '');
// Supports CAM (legacy alias for CAM-01) and CAM-01..CAM-10.
export const supportsLivekit = (cameraId?: string) => expectedRoomForCamera(cameraId) !== null;

const SERVER_STORAGE_KEY = 'fallguard_camera_server_v1';

export function requireLivekitOrigin(value = livekitApiUrl) {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error('Chưa cấu hình máy chủ camera. Cần cập nhật địa chỉ kết nối trong ứng dụng.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('EXPO_PUBLIC_LIVEKIT_API_URL phải là địa chỉ HTTPS gốc của backend.');
  }
  return url.origin;
}

export async function getLivekitOrigin() {
  return requireLivekitOrigin(await AsyncStorage.getItem(SERVER_STORAGE_KEY) ?? livekitApiUrl);
}

// The connection check is public: never send Firebase credentials to an unconfirmed URL.
export async function saveLivekitOrigin(value: string, signal: AbortSignal) {
  const origin = requireLivekitOrigin(value);
  let response: Response;
  try { response = await fetch(`${origin}/health`, { signal, redirect: 'error' }); }
  catch { throw new Error(signal.aborted ? 'Kiểm tra kết nối đã bị hủy hoặc quá hạn.' : 'Không kết nối được địa chỉ này. Kiểm tra máy chủ rồi thử lại.'); }
  if (!response.ok || (response.url && new URL(response.url).origin !== origin)) throw new Error('Địa chỉ này chưa sẵn sàng. Chưa thay đổi cài đặt.');
  let health: { status?: string; service?: string } | null;
  try { health = await response.json(); }
  catch { throw new Error('Địa chỉ này không phải máy chủ FallGuard.'); }
  if (health?.status !== 'ok' || health.service !== 'fallguard-livekit') throw new Error('Địa chỉ này không phải máy chủ FallGuard.');
  if (signal.aborted) throw new Error('Kiểm tra kết nối đã bị hủy hoặc quá hạn.');
  await AsyncStorage.setItem(SERVER_STORAGE_KEY, origin);
}

export interface ViewerSession {
  token: string;
  serverUrl: string;
  cameraId: string;
  roomName: string;
  expiresAt: number;
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Error('Kết nối đã bị hủy hoặc quá hạn.'));
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

export async function livekitRequest<T>(path: string, uid: string, signal: AbortSignal, cameraId?: string, payload?: Record<string, string>): Promise<T> {
  const origin = await abortable(getLivekitOrigin(), signal);
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Hãy đăng xuất và đăng nhập bằng tài khoản Firebase thật để xem camera.');
  for (let attempt = 0; attempt < 2; attempt++) {
    const idToken = await abortable(user.getIdToken(attempt > 0), signal);
    if (signal.aborted || auth.currentUser?.uid !== uid) throw new Error('Phiên đăng nhập đã thay đổi.');
    let response: Response;
    try {
      response = await fetch(`${origin}/api/livekit/${path}`, {
        method: cameraId ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
        body: cameraId ? JSON.stringify({ ...payload, cameraId }) : undefined,
        signal,
      });
    } catch {
      if (signal.aborted) throw new Error('Kết nối đã bị hủy hoặc quá hạn.');
      throw new Error('Không liên lạc được với máy chủ camera. Kiểm tra mạng; nếu vẫn lỗi, chủ camera cần kiểm tra máy chủ hoặc cập nhật địa chỉ kết nối.');
    }
    if (response.status === 401 && attempt === 0) continue;
    if (!response.ok) {
      const messages: Record<number, string> = {
        400: 'Thông tin yêu cầu không hợp lệ. Hãy kiểm tra mã chia sẻ.',
        401: 'Phiên Firebase không hợp lệ. Hãy đăng xuất rồi đăng nhập lại.',
        403: 'Bạn chưa có quyền thực hiện thao tác này.',
        409: 'Lời mời đã được sử dụng hoặc quyền vừa thay đổi. Vui lòng tải lại.',
        404: 'Không tìm thấy camera hoặc mã chia sẻ không hợp lệ.',
        410: 'Lời mời chia sẻ đã hết hạn. Hãy xin chủ camera tạo mã mới.',
        429: 'Bạn tải lại quá nhanh. Vui lòng đợi một phút.',
      };
      throw new Error(messages[response.status] || 'Backend chưa sẵn sàng. Kiểm tra cấu hình server.');
    }
    let data: T;
    try { data = await response.json(); }
    catch {
      if (signal.aborted) throw new Error('Kết nối đã bị hủy hoặc quá hạn.');
      throw new Error('Máy chủ camera trả về dữ liệu không hợp lệ. Chủ camera cần kiểm tra lại địa chỉ kết nối.');
    }
    if (signal.aborted || auth.currentUser?.uid !== uid) throw new Error('Phiên đăng nhập đã thay đổi.');
    return data;
  }
  throw new Error('Không xác thực được phiên Firebase.');
}
