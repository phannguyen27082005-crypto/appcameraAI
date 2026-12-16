import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { registerGlobals, VideoTrack } from '@livekit/react-native';
import { Room, RoomEvent, RemoteVideoTrack, RemoteTrackPublication, RemoteParticipant, Track } from 'livekit-client';
import { useApp } from '../context/AppContext';
import { livekitRequest, ViewerSession } from '../services/livekitService';
import { isCameraVideo, playbackProgress } from '../utils/cameraPlayback';
registerGlobals();
type Status = 'connecting' | 'connected' | 'disconnected';
interface Props { cameraId: string; onStatus: (status: Status) => void }
type VideoRef = { participant: RemoteParticipant; publication: RemoteTrackPublication; source: Track.Source };
export function LiveKitViewer({ cameraId, onStatus }: Props) {
  const { user } = useApp();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [revision, setRevision] = useState(0);
  const [video, setVideo] = useState<VideoRef>();
  const [message, setMessage] = useState('Đang kết nối camera…');
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!active) return;
    let cancelled = false, busy = false, lastFrames = 0, lastFrameAt = Date.now();
    let currentTrack: RemoteVideoTrack | undefined;
    const room = new Room({ adaptiveStream: false, dynacast: false });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const display = (text: string, status: Status) => { if (!cancelled) { setMessage(text); onStatus(status); } };
    const select = () => {
      if (cancelled) return;
      const participant = room.remoteParticipants.get('raspberry-camera-ai');
      const publication = [...(participant?.videoTrackPublications.values() || [])].find(p => isCameraVideo(participant!.identity, p.trackName, p.kind));
      for (const remote of room.remoteParticipants.values()) {
        for (const pub of remote.trackPublications.values()) pub.setSubscribed(remote === participant && pub === publication);
      }
      const track = publication?.track;
      if (participant && publication && track instanceof RemoteVideoTrack && !publication.isMuted) {
        if (currentTrack !== track) { lastFrames = 0; lastFrameAt = Date.now(); }
        currentTrack = track;
        setVideo({ participant, publication, source: publication.source });
      } else {
        currentTrack = undefined; setVideo(undefined);
        display(publication ? 'Đang chờ hình ảnh camera…' : 'Camera đang ngoại tuyến hoặc chưa phát video.', publication ? 'connecting' : 'disconnected');
      }
    };
    room.on(RoomEvent.TrackPublished, select).on(RoomEvent.TrackSubscribed, select)
      .on(RoomEvent.TrackUnsubscribed, select).on(RoomEvent.TrackUnpublished, select)
      .on(RoomEvent.TrackMuted, select).on(RoomEvent.TrackUnmuted, select)
      .on(RoomEvent.ParticipantDisconnected, select)
      .on(RoomEvent.Reconnecting, () => display('Đang kết nối lại camera…', 'connecting'))
      .on(RoomEvent.Reconnected, select)
      .on(RoomEvent.Disconnected, () => { if (!cancelled) { currentTrack = undefined; setVideo(undefined); display('Phiên xem đã ngắt. Kiểm tra quyền hoặc mạng rồi thử lại.', 'disconnected'); } });
    const start = async () => {
      display('Đang kết nối camera…', 'connecting');
      setVideo(undefined);
      try {
        const session = await livekitRequest<ViewerSession>('viewer-token', user.id, controller.signal, cameraId);
        if (session.cameraId !== cameraId || session.roomName !== 'fallguard-cam01' || session.serverUrl !== 'wss://camera-ai-fl2ul0x1.livekit.cloud' || !session.token || session.expiresAt <= Date.now() / 1000) throw new Error('Thông tin phiên xem không hợp lệ.');
        if (cancelled) return;
        await room.connect(session.serverUrl, session.token, { autoSubscribe: false, peerConnectionTimeout: 15000, websocketTimeout: 15000 });
        if (cancelled) { await room.disconnect(); return; }
        select();
      } catch (error) { display(error instanceof Error ? error.message : 'Không kết nối được camera.', 'disconnected'); }
      finally { clearTimeout(timeout); }
    };
    void start();
    const statsTimer = setInterval(async () => {
      if (busy || cancelled || !currentTrack) return;
      busy = true;
      const track = currentTrack;
      try {
        const stats = await track.getReceiverStats();
        if (cancelled || track !== currentTrack) return;
        const frames = stats?.framesDecoded || 0;
        const progress = playbackProgress(frames, lastFrames, lastFrameAt, Date.now());
        if (progress.advanced) { lastFrames = frames; lastFrameAt = Date.now(); display('', 'connected'); }
        else if (progress.stalled) display('Chưa nhận được hình ảnh. Kiểm tra camera và mạng.', 'disconnected');
      } catch { if (Date.now() - lastFrameAt > 15000) display('Không xác nhận được hình ảnh từ camera.', 'disconnected'); }
      finally { busy = false; }
    }, 2000);
    let checking = false;
    const accessTimer = setInterval(async () => {
      if (checking || cancelled) return;
      checking = true;
      const check = new AbortController();
      const limit = setTimeout(() => check.abort(), 10000);
      try {
        const access = await livekitRequest<{ status: string }>('access', user.id, check.signal);
        if (!cancelled && access.status !== 'active') {
          await room.disconnect(); display('Bạn chưa được cấp quyền xem camera.', 'disconnected');
        }
      } catch { if (!cancelled) { await room.disconnect(); display('Không kiểm tra được quyền. Vui lòng kết nối lại.', 'disconnected'); } }
      finally { clearTimeout(limit); checking = false; }
    }, 15000);
    return () => {
      cancelled = true; controller.abort(); clearTimeout(timeout);
      clearInterval(statsTimer); clearInterval(accessTimer);
      room.removeAllListeners(); void room.disconnect();
    };
  }, [active, cameraId, onStatus, revision, user.id]);
  return <View style={styles.container}>
    {active && video && <VideoTrack trackRef={video} objectFit="contain" style={styles.video} />}
    {(!active || message) && <View style={styles.overlay}>
      <Text style={styles.text}>{active ? message : 'Video tạm dừng khi ứng dụng chạy nền.'}</Text>
      {active && <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setRevision(v => v + 1)}><Text style={styles.text}>Kết nối lại</Text></TouchableOpacity>}
    </View>}
  </View>;
}
const styles = StyleSheet.create({
  container: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#081B15', borderRadius: 18, overflow: 'hidden' },
  video: { flex: 1 }, overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: '#081B15CC' },
  text: { color: '#FFFFFF', textAlign: 'center', lineHeight: 22 }, button: { marginTop: 16, padding: 12, backgroundColor: '#235E47', borderRadius: 10 },
});
