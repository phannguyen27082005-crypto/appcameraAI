import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../config/firebase';
import { livekitApiUrl, livekitRequest } from '../services/livekitService';
import { CameraDevice } from '../types';

export function useLivekitCameras(uid: string, revision = 0) {
  const [result, setResult] = useState<{ uid: string; cameras: CameraDevice[]; error: string } | null>(null);
  useEffect(() => {
    if (!livekitApiUrl) return;
    let request: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      const current = auth.currentUser;
      request?.abort();
      request = undefined;
      clearTimeout(timer);
      if (!current || current.uid !== uid) { setResult(null); return; }
      const controller = new AbortController();
      request = controller;
      timer = setTimeout(() => controller.abort(), 15000);
      livekitRequest<{ cameras: { id: string; roomName: string }[] }>('cameras', uid, controller.signal)
        .then(({ cameras }) => {
          if (controller.signal.aborted) return;
          setResult({ uid, error: '', cameras: cameras.map(camera => ({
            id: camera.id, name: 'Camera LiveKit', room: 'Phòng khách', model: 'Raspberry Pi AI',
            resolution: '', fps: 0, bitrate: '', status: 'connecting', ipAddress: '',
            wifiSsid: '', aiDetectionEnabled: true, lastActive: '',
          })) });
        })
        .catch(() => { if (request === controller) setResult({ uid, cameras: [], error: 'Không tải được camera LiveKit. Kiểm tra backend và phiên Firebase rồi mở lại màn hình.' }); })
        .finally(() => { if (request === controller) clearTimeout(timer); });
    };
    const unsubscribe = onAuthStateChanged(auth, refresh);
    const polling = setInterval(refresh, 15000);
    return () => { clearInterval(polling); unsubscribe(); request?.abort(); request = undefined; clearTimeout(timer); };
  }, [uid, revision]);
  return result?.uid === uid ? result : { cameras: [], error: '' };
}
