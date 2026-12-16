/* global LivekitClient */
(() => {
  const video = document.getElementById('video');
  const status = document.getElementById('status');
  const play = document.getElementById('play');
  let room;
  let generation = 0;
  let track;
  let videoTimer;
  const waitForVideo = () => {
    clearTimeout(videoTimer);
    videoTimer = setTimeout(() => {
      report('disconnected', 'Chưa nhận được hình ảnh sau 15 giây. Kiểm tra Pi phát video vào fallguard-cam01, kết nối mạng và codec; nhấn tải lại để thử lại.');
    }, 15000);
  };
  const report = (state, message) => {
    status.textContent = message || '';
    status.hidden = state === 'connected';
    window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'status', state }));
  };
  const detach = () => {
    if (track) track.detach(video);
    track = undefined;
    video.srcObject = null;
    play.hidden = true;
  };
  video.addEventListener('playing', () => { clearTimeout(videoTimer); report('connected'); });
  video.addEventListener('waiting', () => { report('connecting', 'Đang chờ hình ảnh…'); waitForVideo(); });
  play.onclick = () => video.play().then(() => { play.hidden = true; }).catch(() => report('disconnected', 'Không phát được video.'));

  window.fallguardConnect = async ({ serverUrl, token }) => {
    const current = ++generation;
    clearTimeout(videoTimer);
    if (room) await room.disconnect();
    detach();
    if (current !== generation) return;
    if (!window.RTCPeerConnection || !window.LivekitClient) {
      report('disconnected', 'WebView chưa hỗ trợ WebRTC. Hãy dùng bản Development Build với LiveKit SDK.');
      return;
    }
    report('connecting', 'Đang kết nối LiveKit…');
    const next = new LivekitClient.Room({ adaptiveStream: true });
    room = next;
    next.on(LivekitClient.RoomEvent.TrackSubscribed, (newTrack) => {
      if (current !== generation || newTrack.kind !== LivekitClient.Track.Kind.Video || track) return;
      track = newTrack;
      newTrack.attach(video);
      video.muted = true;
      video.play().catch(() => { play.hidden = false; });
    });
    next.on(LivekitClient.RoomEvent.TrackUnsubscribed, (oldTrack) => {
      if (oldTrack === track) {
        detach();
        report('connecting', 'Camera đã dừng phát. Đang chờ camera…');
        waitForVideo();
      }
    });
    next.on(LivekitClient.RoomEvent.Reconnecting, () => report('connecting', 'Đang nối lại LiveKit…'));
    next.on(LivekitClient.RoomEvent.Reconnected, () => {
      if (track && video.readyState >= 2 && !video.paused) report('connected');
      else report('connecting', 'Đang chờ hình ảnh…');
    });
    next.on(LivekitClient.RoomEvent.Disconnected, () => {
      if (current === generation) {
        clearTimeout(videoTimer);
        detach();
        report('disconnected', 'Mất kết nối. Nhấn nút tải lại để lấy token mới.');
      }
    });
    try {
      await next.connect(serverUrl, token, { autoSubscribe: true });
      if (current !== generation) { await next.disconnect(); return; }
      if (!track || video.readyState < 2 || video.paused) {
        report('connecting', 'Đã vào phòng. Đang chờ camera phát video…');
        waitForVideo();
      }
    } catch {
      report('disconnected', 'Không kết nối được LiveKit. Kiểm tra mạng hoặc nhấn tải lại.');
    }
  };
  window.addEventListener('pagehide', () => { generation++; clearTimeout(videoTimer); room?.disconnect(); detach(); });
  window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'ready' }));
})();
