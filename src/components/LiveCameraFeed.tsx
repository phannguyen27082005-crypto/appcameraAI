import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Modal,
  StatusBar,
} from 'react-native';
import { WebView } from 'react-native-webview';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { CameraDevice } from '../types';
import { LiveKitViewer } from './LiveKitViewer';
import { supportsLivekit } from '../services/livekitService';

interface LiveCameraFeedProps {
  camera?: CameraDevice | null;
  onToggleFullscreen?: () => void;
  isSimulatingFall?: boolean;
  onConnectionStatus?: (status: 'connecting' | 'connected' | 'disconnected') => void;
}

// Script & CSS cưỡng chế luồng Camera vừa khít 100% khung hình cả Dọc và Ngang:
// 1. Thêm meta viewport để WebView hiển thị đúng tỷ lệ chuẩn mobile, không bị zoom desktop.
// 2. Ẩn triệt để tất cả tiêu đề HTML thô ngoài web (như "CAMERA AI PHAT HIEN TE NGA").
// 3. Ép ảnh / video camera căn giữa, vừa khít 100% khung hình với object-fit: contain và nền đen #000000.
const INJECTED_FIT_JS = `
  (function() {
    if (window.__fallguardStreamObserver) return;
    window.__fallguardStreamObserver = true;
    try {
      var meta = document.querySelector('meta[name="viewport"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'viewport';
        (document.head || document.documentElement).appendChild(meta);
      }
      meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
    } catch(e) {}

    try {
      var css = document.getElementById('fallguard-stream-css');
      if (!css) {
        css = document.createElement('style');
        css.id = 'fallguard-stream-css';
        (document.head || document.documentElement).appendChild(css);
      }
      css.innerHTML = \`
        * {
          margin: 0 !important;
          padding: 0 !important;
          box-sizing: border-box !important;
        }
        html, body {
          width: 100vw !important;
          height: 100vh !important;
          max-width: 100vw !important;
          max-height: 100vh !important;
          background-color: #000000 !important;
          overflow: hidden !important;
          display: flex !important;
          align-items: center !important;
          justify-content: center !important;
        }
        /* Ẩn hoàn toàn tất cả các chữ tiêu đề HTML trên web để chỉ tập trung vào video camera */
        h1, h2, h3, h4, h5, p, span, header, footer, b, font, div:not(:has(img)):not(:has(video)) {
          display: none !important;
        }
        /* Phóng to hoặc thu nhỏ ảnh video camera vừa khít cả chiều ngang và dọc */
        img, video, canvas {
          display: block !important;
          position: fixed !important;
          top: 0 !important;
          left: 0 !important;
          right: 0 !important;
          bottom: 0 !important;
          margin: auto !important;
          width: 100vw !important;
          height: 100vh !important;
          max-width: 100vw !important;
          max-height: 100vh !important;
          object-fit: contain !important;
          object-position: center !important;
          background-color: #000000 !important;
          z-index: 999999 !important;
        }
      \`;
    } catch(e) {}

    function fitMedia() {
      try {
        var imgs = document.querySelectorAll('img, video, canvas');
        if (imgs.length > 0) {
          var target = imgs[0];
          target.style.position = 'fixed';
          target.style.top = '0';
          target.style.left = '0';
          target.style.right = '0';
          target.style.bottom = '0';
          target.style.margin = 'auto';
          target.style.width = '100vw';
          target.style.height = '100vh';
          target.style.objectFit = 'contain';
          target.style.objectPosition = 'center';
          target.style.backgroundColor = '#000000';
          target.style.zIndex = '999999';

          if (document.body) {
            document.body.style.backgroundColor = '#000000';
            document.body.style.overflow = 'hidden';
            var children = document.body.children;
            for (var i = 0; i < children.length; i++) {
              var child = children[i];
              if (child !== target && !child.contains(target)) {
                child.style.display = 'none';
              }
            }
          }

          var ready = target.tagName === 'IMG' ? target.naturalWidth > 0 : target.tagName === 'VIDEO' ? target.readyState >= 2 : false;
          if (ready && !window.__fallguardStreamReady && window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.__fallguardStreamReady = true;
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'STREAM_CONNECTED' }));
          }
        }
      } catch(e) {}
    }

    fitMedia();
    var timer = setInterval(function() {
      fitMedia();
      if (window.__fallguardStreamReady) clearInterval(timer);
    }, 500);
    window.addEventListener('pagehide', function() { clearInterval(timer); });
  })();
  true;
`;

export const LiveCameraFeed: React.FC<LiveCameraFeedProps> = (props) => (
  <LiveCameraFeedContent key={JSON.stringify([props.camera?.id, props.camera?.ipAddress, props.camera?.tailscaleIp, props.camera?.streamUrl, props.camera?.connectionMode])} {...props} />
);

const LiveCameraFeedContent: React.FC<LiveCameraFeedProps> = ({
  camera = null,
  onToggleFullscreen,
  isSimulatingFall = false,
  onConnectionStatus,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFsControls, setShowFsControls] = useState(true);

  // 3 trạng thái kết nối rõ ràng: 'connecting' | 'connected' | 'disconnected'
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [streamReloadKey, setStreamReloadKey] = useState(0);
  const [isLivekit, setIsLivekit] = useState(false);
  const canUseLivekit = supportsLivekit(camera?.id);

  useEffect(() => {
    onConnectionStatus?.(connectionStatus);
  }, [connectionStatus, onConnectionStatus]);

  // Chế độ kết nối đang chọn xem: 'lan' (nội bộ) hoặc 'tailscale' (từ xa qua 4G/5G)
  const [activeNetworkMode, setActiveNetworkMode] = useState<'lan' | 'tailscale'>(
    camera?.connectionMode === 'tailscale' && camera?.tailscaleIp ? 'tailscale' : 'lan'
  );

  // Chuẩn hóa Stream URL từ camera Raspberry Pi (hỗ trợ cả LAN IP và Tailscale IP)
  const getStreamUrl = (mode: 'lan' | 'tailscale'): string => {
    if (!camera) return '';

    const port = camera.port || 5000;

    // 1. Chế độ Tailscale (xem từ xa khi ra ngoài / dùng 4G/5G)
    if (mode === 'tailscale' && camera.tailscaleIp) {
      const cleanTailscale = camera.tailscaleIp
        .split(' ')[0]
        .replace(/^https?:\/\//i, '')
        .replace(/:\d+.*$/, '')
        .replace(/\/.*$/, '')
        .trim();
      return `http://${cleanTailscale}:${port}/stream`;
    }

    // 2. Chế độ Mạng nội bộ (LAN)
    const customUrl = camera.streamUrl?.trim();
    if (customUrl && !customUrl.includes('100.')) {
      if (!customUrl.startsWith('http://') && !customUrl.startsWith('https://')) {
        return `http://${customUrl}`;
      }
      return customUrl;
    }

    const rawIp = camera.ipAddress || '172.20.10.3';
    const cleanHost = rawIp
      .split(' ')[0]
      .replace(/^https?:\/\//i, '')
      .replace(/:\d+.*$/, '')
      .replace(/\/.*$/, '')
      .trim();

    return `http://${cleanHost}:${port}/stream`;
  };

  const streamUri = isLivekit ? '' : getStreamUrl(activeNetworkMode);

  useEffect(() => {
    if (isLivekit) return;

    // A timeout is a failure, never evidence that a camera is connected.
    const autoDismissTimer = setTimeout(() => {
      setConnectionStatus((prev) => (prev === 'connecting' ? 'disconnected' : prev));
    }, 15000);

    return () => clearTimeout(autoDismissTimer);
  }, [camera?.id, camera?.ipAddress, camera?.tailscaleIp, activeNetworkMode, streamReloadKey, isLivekit]);

  // Lắng nghe sự kiện xoay điện thoại vật lý (Tự động mở toàn màn hình khi xoay ngang)
  useEffect(() => {
    let subscription: ScreenOrientation.Subscription | null = null;
    try {
      subscription = ScreenOrientation.addOrientationChangeListener((evt) => {
        const orientation = evt.orientationInfo.orientation;
        if (
          orientation === ScreenOrientation.Orientation.LANDSCAPE_LEFT ||
          orientation === ScreenOrientation.Orientation.LANDSCAPE_RIGHT
        ) {
          setIsFullscreen(true);
        } else if (
          orientation === ScreenOrientation.Orientation.PORTRAIT_UP ||
          orientation === ScreenOrientation.Orientation.PORTRAIT_DOWN
        ) {
          setIsFullscreen(false);
        }
      });
    } catch {}

    return () => {
      if (subscription) {
        ScreenOrientation.removeOrientationChangeListener(subscription);
      }
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  // Mở chế độ xoay ngang toàn màn hình (Landscape Fullscreen)
  const enterFullscreen = async () => {
    setIsFullscreen(true);
    onToggleFullscreen?.();
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT);
    } catch (e) {
      console.log('[ORIENTATION] Error lock landscape:', e);
    }
  };

  // Trở lại chế độ dọc thông thường
  const exitFullscreen = async () => {
    setIsFullscreen(false);
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    } catch (e) {
      console.log('[ORIENTATION] Error lock portrait:', e);
    }
  };

  const handleReloadStream = () => {
    setConnectionStatus('connecting');
    setStreamReloadKey((prev) => prev + 1);
  };

  const handleSwitchNetworkMode = (newMode: 'lan' | 'tailscale') => {
    setActiveNetworkMode(newMode);
    setConnectionStatus('connecting');
    setStreamReloadKey((prev) => prev + 1);
  };

  const hasLiveCamera = isLivekit || Boolean(camera && streamUri);
  const hasBothIps = !isLivekit && Boolean(camera?.ipAddress && camera?.tailscaleIp);

  const selectTransport = (cloud: boolean) => {
    setIsLivekit(cloud);
    if (!cloud) setActiveNetworkMode('lan');
    setConnectionStatus('connecting');
    setStreamReloadKey(previous => previous + 1);
  };

  return (
    <View style={styles.container}>
      {canUseLivekit && (
        <View style={styles.transportRow}>
          {([{ cloud: false, label: 'LAN' }, { cloud: true, label: 'LiveKit Cloud' }]).map(option => (
            <TouchableOpacity key={option.label} accessibilityRole="button"
              accessibilityState={{ selected: isLivekit === option.cloud }}
              style={[styles.transportButton, isLivekit === option.cloud && styles.transportSelected]}
              onPress={() => selectTransport(option.cloud)}>
              <Text style={styles.transportText}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={styles.videoSurface}>
        {/* LUỒNG CAMERA THẬT TỪ RASPBERRY PI */}
        {isLivekit ? (
          <View style={StyleSheet.absoluteFill}>
            {!isFullscreen && <LiveKitViewer key={`livekit-${camera?.id}-${streamReloadKey}`} cameraId={camera!.id} onStatus={setConnectionStatus} />}
          </View>
        ) : hasLiveCamera ? (
          <View style={StyleSheet.absoluteFill}>
            <WebView
              key={`${streamUri}-${streamReloadKey}`}
              source={{ uri: streamUri }}
              style={styles.liveStreamWebView}
              injectedJavaScriptBeforeContentLoaded={INJECTED_FIT_JS}
              injectedJavaScript={INJECTED_FIT_JS}
              originWhitelist={['*']}
              mixedContentMode="always"
              allowsInlineMediaPlayback={true}
              mediaPlaybackRequiresUserAction={false}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              scrollEnabled={false}
              bounces={false}
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              scalesPageToFit={false}
              onLoadStart={() => {
                setConnectionStatus('connecting');
              }}
              onMessage={(e) => {
                try {
                  const data = JSON.parse(e.nativeEvent.data);
                  if (data.type === 'STREAM_CONNECTED') {
                    setConnectionStatus('connected');
                  }
                } catch {}
              }}
              onError={() => {
                setConnectionStatus('disconnected');
              }}
              onHttpError={(e) => {
                if (e.nativeEvent.statusCode >= 400) {
                  setConnectionStatus('disconnected');
                }
              }}
            />

            {/* TRẠNG THÁI 1: ĐANG KẾT NỐI CAMERA (TỰ ĐỘNG BIẾN MẤT KHI CÓ HÌNH HOẶC CHẠM VÀO) */}
            {connectionStatus === 'connecting' && (
              <TouchableOpacity
                style={styles.streamLoadingOverlay}
                activeOpacity={0.9}
                onPress={handleReloadStream}
              >
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.streamLoadingText}>
                  Đang kết nối camera ({activeNetworkMode === 'tailscale' ? 'Tailscale từ xa' : 'Mạng nội bộ LAN'})...
                </Text>
                <Text style={styles.streamLoadingSub}>{streamUri}</Text>
              </TouchableOpacity>
            )}

            {/* TRẠNG THÁI 3: MẤT KẾT NỐI CAMERA */}
            {connectionStatus === 'disconnected' && (
              <View style={styles.streamErrorOverlay}>
                <View style={styles.errorIconCircle}>
                  <Ionicons name="videocam-off-outline" size={30} color="#F87171" />
                </View>
                <Text style={styles.streamErrorTitle}>
                  Mất kết nối với {camera?.name || 'Camera'}
                </Text>

                {activeNetworkMode === 'lan' ? (
                  <Text style={styles.streamErrorSub}>
                    Không phản hồi từ IP nội bộ: {streamUri}{'\n'}
                    {camera?.tailscaleIp
                      ? 'Bạn vừa chuyển sang 4G/5G hoặc ra khỏi nhà? Hãy chuyển sang luồng Tailscale.'
                      : 'Đảm bảo Raspberry Pi đang bật và cùng kết nối Wi-Fi với điện thoại.'}
                  </Text>
                ) : (
                  <Text style={styles.streamErrorSub}>
                    Chưa nhận được luồng qua Tailscale: {streamUri}{'\n'}
                    Hãy đảm bảo ứng dụng Tailscale trên điện thoại đã BẬT (Connected) và Raspberry Pi đang online.
                  </Text>
                )}

                <View style={styles.errorActionRow}>
                  {/* Nút tải lại */}
                  <TouchableOpacity
                    style={styles.retryBtn}
                    onPress={handleReloadStream}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="reload" size={14} color="#FFFFFF" style={{ marginRight: 5 }} />
                    <Text style={styles.retryBtnText}>Tải lại luồng</Text>
                  </TouchableOpacity>

                  {/* Nút chuyển đổi LAN <-> Tailscale thông minh khi lỗi */}
                  {activeNetworkMode === 'lan' && camera?.tailscaleIp ? (
                    <TouchableOpacity
                      style={styles.switchModeBtn}
                      onPress={() => handleSwitchNetworkMode('tailscale')}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="globe-outline" size={14} color={colors.primary} style={{ marginRight: 5 }} />
                      <Text style={styles.switchModeBtnText}>Dùng Tailscale</Text>
                    </TouchableOpacity>
                  ) : activeNetworkMode === 'tailscale' && camera?.ipAddress ? (
                    <TouchableOpacity
                      style={styles.switchModeBtn}
                      onPress={() => handleSwitchNetworkMode('lan')}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="home-outline" size={14} color={colors.primary} style={{ marginRight: 5 }} />
                      <Text style={styles.switchModeBtnText}>Dùng LAN</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            )}
          </View>
        ) : (
          /* KHI CHƯA KẾT NỐI CAMERA */
          <View style={styles.noCameraPlaceholder}>
            <Ionicons name="videocam-outline" size={40} color="#64748B" />
            <Text style={styles.noCameraTitle}>Chưa kết nối camera</Text>
            <Text style={styles.noCameraSub}>
              Vui lòng kết nối Raspberry Pi trong phần Cài đặt thiết bị
            </Text>
          </View>
        )}

        {/* THANH THÔNG TIN GÓC TRÊN */}
        <View style={styles.topOverlayRow} pointerEvents="box-none">
          {/* Trạng thái kết nối trực quan */}
          <View style={styles.liveIndicatorPill}>
            {connectionStatus === 'connected' ? (
              <>
                <View style={styles.redLiveDot} />
                <Text style={styles.liveIndicatorText}>TRỰC TIẾP</Text>
              </>
            ) : connectionStatus === 'connecting' ? (
              <>
                <ActivityIndicator size="small" color="#FBBF24" style={{ marginRight: 5, transform: [{ scale: 0.7 }] }} />
                <Text style={[styles.liveIndicatorText, { color: '#FBBF24' }]}>ĐANG KẾT NỐI</Text>
              </>
            ) : (
              <>
                <View style={[styles.redLiveDot, { backgroundColor: '#94A3B8' }]} />
                <Text style={[styles.liveIndicatorText, { color: '#94A3B8' }]}>MẤT KẾT NỐI</Text>
              </>
            )}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {/* Chuyển nhanh chế độ LAN / Tailscale nếu camera có cả 2 */}
            {hasBothIps && (
              <TouchableOpacity
                style={styles.networkTogglePill}
                onPress={() => handleSwitchNetworkMode(activeNetworkMode === 'lan' ? 'tailscale' : 'lan')}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={activeNetworkMode === 'tailscale' ? 'globe-outline' : 'wifi-outline'}
                  size={12}
                  color="#FFFFFF"
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.networkToggleText}>
                  {activeNetworkMode === 'tailscale' ? 'Tailscale' : 'LAN'}
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.fpsPill}>
              <Text style={styles.fpsText} numberOfLines={1}>
                {camera?.id && camera.id.length <= 10 ? camera.id : 'CAM 01'}{isLivekit ? ' · LiveKit' : ` · ${camera?.fps || 30} FPS`}
              </Text>
            </View>
          </View>
        </View>

        {/* THANH ĐIỀU KHIỂN DƯỚI VIDEO */}
        <View style={styles.bottomOverlayRow} pointerEvents="box-none">
          <View style={styles.qualityBadge}>
            <Text style={styles.qualityText}>
              {isLivekit ? 'LiveKit Cloud' : `${camera?.resolution?.split(' ')[0] || '1080P'} · ${activeNetworkMode === 'tailscale' ? '4G/VPN' : 'LAN'}`}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {/* Nút tải lại luồng */}
            {hasLiveCamera && (
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={handleReloadStream}
                activeOpacity={0.7}
              >
                <Ionicons name="refresh-outline" size={17} color="#FFFFFF" />
              </TouchableOpacity>
            )}

            {/* Nút Phóng to & Xoay ngang toàn màn hình (Landscape Fullscreen) */}
            <TouchableOpacity
              style={styles.fullscreenBtn}
              onPress={enterFullscreen}
              activeOpacity={0.8}
            >
              <Ionicons name="scan-outline" size={17} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ==================== MODAL XOAY NGANG TOÀN MÀN HÌNH (LANDSCAPE FULLSCREEN) ==================== */}
      <Modal
        visible={isFullscreen}
        transparent={false}
        animationType="fade"
        statusBarTranslucent={true}
        supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
        onRequestClose={exitFullscreen}
      >
        <StatusBar hidden={true} />
        <View style={styles.fullscreenContainer}>
          {isLivekit ? (
            isFullscreen && <LiveKitViewer key={`livekit-fs-${camera?.id}-${streamReloadKey}`} cameraId={camera!.id} onStatus={setConnectionStatus} />
          ) : hasLiveCamera ? (
            <WebView
              key={`fs-${streamUri}-${streamReloadKey}`}
              source={{ uri: streamUri }}
              style={styles.fullscreenWebView}
              injectedJavaScriptBeforeContentLoaded={INJECTED_FIT_JS}
              injectedJavaScript={INJECTED_FIT_JS}
              originWhitelist={['*']}
              mixedContentMode="always"
              allowsInlineMediaPlayback={true}
              mediaPlaybackRequiresUserAction={false}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              scrollEnabled={false}
              bounces={false}
              scalesPageToFit={false}
            />
          ) : (
            <View style={styles.noCameraPlaceholder}>
              <Ionicons name="videocam-outline" size={54} color="#64748B" />
              <Text style={styles.noCameraTitle}>Chưa kết nối camera</Text>
            </View>
          )}

          {/* Chạm vào màn hình để ẩn / hiện thanh điều khiển toàn màn hình */}
          {!isLivekit && <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setShowFsControls((prev) => !prev)}
          />}

          {/* Thanh HUD Điều khiển góc trên toàn màn hình */}
          {(showFsControls || isLivekit) && (
            <View style={styles.fsTopOverlayBar} pointerEvents="box-none">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.liveIndicatorPill}>
                  <View style={styles.redLiveDot} />
                  <Text style={styles.liveIndicatorText}>{isLivekit && connectionStatus !== 'connected' ? 'CHỜ VIDEO' : 'TRỰC TIẾP'}</Text>
                </View>
                <View>
                  <Text style={styles.fsCameraTitle}>
                    {camera?.name || 'Raspberry Pi AI'} ({camera?.room || 'Phòng khách'})
                  </Text>
                  <Text style={styles.fsCameraSub}>
                    {isLivekit ? `${camera?.id} · LiveKit Cloud` : `${camera?.id || 'CAM 01'} · ${camera?.fps || 30} FPS · ${activeNetworkMode === 'tailscale' ? 'Tailscale 4G' : 'LAN Nội bộ'}`}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {canUseLivekit && (
                  <TouchableOpacity accessibilityRole="button" style={styles.fsModeBtn} onPress={() => selectTransport(!isLivekit)}>
                    <Text style={styles.transportText}>{isLivekit ? 'Chuyển LAN' : 'LiveKit Cloud'}</Text>
                  </TouchableOpacity>
                )}
                {hasBothIps && (
                  <TouchableOpacity
                    style={styles.fsModeBtn}
                    onPress={() => handleSwitchNetworkMode(activeNetworkMode === 'lan' ? 'tailscale' : 'lan')}
                  >
                    <Ionicons
                      name={activeNetworkMode === 'tailscale' ? 'globe-outline' : 'wifi-outline'}
                      size={14}
                      color="#FFFFFF"
                      style={{ marginRight: 4 }}
                    />
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                      {activeNetworkMode === 'tailscale' ? 'Tailscale' : 'LAN'}
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.fsActionBtn}
                  onPress={handleReloadStream}
                  activeOpacity={0.8}
                >
                  <Ionicons name="refresh" size={20} color="#FFFFFF" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.fsExitFullscreenBtn}
                  onPress={exitFullscreen}
                  activeOpacity={0.8}
                >
                  <Ionicons name="contract" size={22} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Banner Cảnh báo nổi bật khi té ngã toàn màn hình */}
          {isSimulatingFall && (
            <View style={styles.fsAlertBanner}>
              <Ionicons name="warning" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.fsAlertText}>
                🚨 CẢNH BÁO TÉ NGÃ: Hệ thống đang giám sát và đã gửi tín hiệu khẩn cấp!
              </Text>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  transportRow: { flexDirection: 'row', padding: 6, gap: 6, backgroundColor: '#0B1120' },
  transportButton: { flex: 1, minHeight: 44, padding: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  transportSelected: { backgroundColor: colors.primary },
  transportText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  container: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#000000',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  videoSurface: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  liveStreamWebView: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  streamLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  streamLoadingText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
  },
  streamLoadingSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 4,
    textAlign: 'center',
  },
  streamErrorOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  errorIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  streamErrorTitle: {
    color: '#F87171',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 4,
  },
  streamErrorSub: {
    color: '#94A3B8',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 12,
  },
  errorActionRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  switchModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  switchModeBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  noCameraPlaceholder: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0B1120',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  noCameraTitle: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
  },
  noCameraSub: {
    color: '#64748B',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
  topOverlayRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveIndicatorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  redLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginRight: 6,
  },
  liveIndicatorText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  networkTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  networkToggleText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  fpsPill: {
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  fpsText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  bottomOverlayRow: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  qualityBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  qualityText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullscreenBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* STYLES LANDSCAPE FULLSCREEN */
  fullscreenContainer: {
    flex: 1,
    backgroundColor: '#000000',
    position: 'relative',
  },
  fullscreenWebView: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  fsTopOverlayBar: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 24 : 16,
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fsCameraTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  fsCameraSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 1,
  },
  fsModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  fsActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fsExitFullscreenBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fsAlertBanner: {
    position: 'absolute',
    bottom: 20,
    left: 24,
    right: 24,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  fsAlertText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
