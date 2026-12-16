import { auth } from '../config/firebase';

export const livekitApiUrl = (process.env.EXPO_PUBLIC_LIVEKIT_API_URL || '').replace(/\/+$/, '');
// Both IDs refer to the same physical camera and server-side ACL.
export const supportsLivekit = (cameraId?: string) => cameraId === 'CAM' || cameraId === 'CAM-01';

export function requireLivekitOrigin() {
  const url = new URL(livekitApiUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('EXPO_PUBLIC_LIVEKIT_API_URL phải là địa chỉ HTTPS gốc của backend.');
  }
  return url.origin;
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
  const origin = requireLivekitOrigin();
  const user = auth.currentUser;
  if (!user || user.uid !== uid) throw new Error('Hãy đăng xuất và đăng nhập bằng tài khoản Firebase thật để xem camera.');
  for (let attempt = 0; attempt < 2; attempt++) {
    const idToken = await abortable(user.getIdToken(attempt > 0), signal);
    if (signal.aborted || auth.currentUser?.uid !== uid) throw new Error('Phiên đăng nhập đã thay đổi.');
    const response = await fetch(`${origin}/api/livekit/${path}`, {
      method: cameraId ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
      body: cameraId ? JSON.stringify({ ...payload, cameraId }) : undefined,
      signal,
    });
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
    const data: T = await response.json();
    if (signal.aborted || auth.currentUser?.uid !== uid) throw new Error('Phiên đăng nhập đã thay đổi.');
    return data;
  }
  throw new Error('Không xác thực được phiên Firebase.');
}
