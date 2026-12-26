import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ScreenOrientation from 'expo-screen-orientation';
import { registerGlobals, VideoTrack } from '@livekit/react-native';
import { Room, RoomEvent, RemoteVideoTrack, RemoteTrackPublication, RemoteParticipant, Track } from 'livekit-client';
import { useApp } from '../context/AppContext';
import { getLivekitOrigin, livekitRequest, ViewerSession } from '../services/livekitService';
import { expectedRoomForCamera, isCameraVideo, playbackProgress } from '../utils/cameraPlayback';
registerGlobals();
type Status = 'connecting' | 'connected' | 'disconnected';
interface Props { cameraId: string; isFocused?: boolean; activeAlertText?: string | null; onStatus: (status: Status) => void }
type VideoRef = { participant: RemoteParticipant; publication: RemoteTrackPublication; source: Track.Source };
export function LiveKitViewer({ cameraId, isFocused = true, activeAlertText = null, onStatus }: Props) {
  const { user } = useApp();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [revision, setRevision] = useState(0);
  const [video, setVideo] = useState<VideoRef>();
  const [message, setMessage] = useState('Đang kết nối camera…');
  const [status, setStatus] = useState<Status>('connecting');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFsControls, setShowFsControls] = useState(true);
  const onStatusRef = useRef(onStatus);
  const statusRef = useRef<Status>('connecting');
  const connectedOriginRef = useRef<string | null>(null);
  const wasFocusedRef = useRef(isFocused);
  const fullscreenActive = isFullscreen && isFocused;
  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    setShowFsControls(true);
  }, []);
  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
  }, []);
  useEffect(() => {
    onStatusRef.current = onStatus;
  }, [onStatus]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    const lock = fullscreenActive
      ? ScreenOrientation.OrientationLock.LANDSCAPE
      : ScreenOrientation.OrientationLock.PORTRAIT_UP;
    ScreenOrientation.lockAsync(lock).catch(() => {});
  }, [fullscreenActive]);
  useEffect(() => () => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  // Keep the LiveKit room alive across tab switches; auto-reconnect on return only if disconnected or server URL changed.
  useEffect(() => {
    const becameFocused = isFocused && !wasFocusedRef.current;
    wasFocusedRef.current = isFocused;
    if (!becameFocused || !active) return;
    let cancelled = false;
    void (async () => {
      let originChanged = false;
      try {
        const currentOrigin = await getLivekitOrigin();
        originChanged = connectedOriginRef.current !== null && currentOrigin !== connectedOriginRef.current;
      } catch {
        originChanged = true;
      }
      if (!cancelled && (originChanged || statusRef.current === 'disconnected')) {
        setRevision(v => v + 1);
      }
    })();
    return () => { cancelled = true; };
  }, [isFocused, active]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false, busy = false, lastFrames = 0, lastFrameAt = Date.now();
    let currentTrack: RemoteVideoTrack | undefined;
    const room = new Room({ adaptiveStream: false, dynacast: false });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const display = (text: string, nextStatus: Status) => {
      if (!cancelled) {
        statusRef.current = nextStatus;
        setStatus(nextStatus);
        setMessage(text);
        onStatusRef.current(nextStatus);
      }
    };
    const select = () => {
      if (cancelled) return;
      let participant: RemoteParticipant | undefined;
      let publication: RemoteTrackPublication | undefined;
      for (const remote of room.remoteParticipants.values()) {
        const match = [...remote.videoTrackPublications.values()].find(p =>
          isCameraVideo(remote.identity, p.trackName, p.kind, cameraId)
        );
        if (match) {
          participant = remote;
          publication = match;
          break;
        }
      }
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
        display(
          publication
            ? 'Đang chờ hình ảnh camera…'
            : `${cameraId} chưa có thiết bị phát video. Bật camera rồi bấm Kết nối lại.`,
          publication ? 'connecting' : 'disconnected',
        );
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
        const expectedRoom = expectedRoomForCamera(cameraId);
        if (!expectedRoom) throw new Error('Mã camera không hợp lệ.');
        connectedOriginRef.current = await getLivekitOrigin();
        const session = await livekitRequest<ViewerSession>('viewer-token', user.id, controller.signal, cameraId);
        if (session.cameraId !== cameraId || session.roomName !== expectedRoom || session.serverUrl !== 'wss://camera-ai-fl2ul0x1.livekit.cloud' || !session.token || session.expiresAt <= Date.now() / 1000) throw new Error('Thông tin phiên xem không hợp lệ.');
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
  }, [active, cameraId, revision, user.id]);
  const statusLabel = status === 'connected' ? 'TRỰC TIẾP' : status === 'connecting' ? 'ĐANG KẾT NỐI' : 'CHƯA KẾT NỐI';
  const statusDotColor = status === 'connected' ? '#22C55E' : status === 'connecting' ? '#FBBF24' : '#94A3B8';
  return <>
    <View style={styles.container}>
      {active && video && !fullscreenActive && <VideoTrack trackRef={video} objectFit="contain" style={styles.video} />}
      {!!activeAlertText && !fullscreenActive && (
        <View style={styles.inlineAlertBanner}>
          <Ionicons name="warning" size={16} color="#FFFFFF" />
          <Text style={styles.inlineAlertText} numberOfLines={2}>{activeAlertText}</Text>
        </View>
      )}
      {active && video && !fullscreenActive && !message && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Xem toàn màn hình quay ngang"
          style={styles.fullscreenBtn}
          activeOpacity={0.8}
          onPress={enterFullscreen}
        >
          <Ionicons name="expand-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      )}
      {(!active || message) && <View style={styles.overlay}>
        <Text style={styles.text}>{active ? message : 'Video tạm dừng khi ứng dụng chạy nền.'}</Text>
        {active && <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setRevision(v => v + 1)}><Text style={styles.text}>Kết nối lại</Text></TouchableOpacity>}
      </View>}
    </View>
    <Modal
      visible={fullscreenActive}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={exitFullscreen}
    >
      <StatusBar hidden />
      <View style={styles.fsContainer}>
        <Pressable style={styles.fsVideoWrap} onPress={() => setShowFsControls(prev => !prev)}>
          {active && video && <VideoTrack trackRef={video} objectFit="contain" style={styles.video} />}
        </Pressable>
        {(!active || !!message) && (
          <View style={styles.overlay}>
            <Text style={styles.text}>{active ? message : 'Video tạm dừng khi ứng dụng chạy nền.'}</Text>
            {active && <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setRevision(v => v + 1)}><Text style={styles.text}>Kết nối lại</Text></TouchableOpacity>}
          </View>
        )}
        {(showFsControls || !active || !!message) && (
          <View style={styles.fsTopBar} pointerEvents="box-none">
            <View style={styles.fsBadge}>
              <View style={[styles.fsDot, { backgroundColor: statusDotColor }]} />
              <Text style={styles.fsBadgeText}>{statusLabel} · {cameraId}</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Thoát toàn màn hình"
              style={styles.fsExitBtn}
              activeOpacity={0.8}
              onPress={exitFullscreen}
            >
              <Ionicons name="contract-outline" size={20} color="#FFFFFF" />
              <Text style={styles.fsExitText}>Thu nhỏ</Text>
            </TouchableOpacity>
          </View>
        )}
        {!!activeAlertText && (
          <View style={styles.fsAlertBanner}>
            <Ionicons name="warning" size={18} color="#FFFFFF" />
            <Text style={styles.fsAlertText}>{activeAlertText}</Text>
          </View>
        )}
      </View>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  container: { width: '100%', aspectRatio: 4 / 3, backgroundColor: '#081B15', borderRadius: 18, overflow: 'hidden' },
  video: { flex: 1 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: '#081B15CC' },
  text: { color: '#FFFFFF', textAlign: 'center', lineHeight: 22 },
  button: { marginTop: 16, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: '#235E47', borderRadius: 10 },
  fullscreenBtn: { position: 'absolute', right: 12, bottom: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: '#081B15B3', alignItems: 'center', justifyContent: 'center' },
  fsContainer: { flex: 1, backgroundColor: '#000000' },
  fsVideoWrap: { flex: 1 },
  fsTopBar: { position: 'absolute', top: 18, left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fsBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#00000099' },
  fsDot: { width: 8, height: 8, borderRadius: 4 },
  fsBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  fsExitBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#000000B3' },
  fsExitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  inlineAlertBanner: { position: 'absolute', top: 10, left: 10, right: 10, zIndex: 10, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: '#DC2626E6' },
  inlineAlertText: { flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  fsAlertBanner: { position: 'absolute', bottom: 20, left: 24, right: 24, zIndex: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, backgroundColor: '#DC2626F0' },
  fsAlertText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', textAlign: 'center' },
});
