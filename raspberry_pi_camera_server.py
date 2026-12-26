"""
HƯỚNG DẪN CHẠY TRÊN RASPBERRY PI
================================
File này tích hợp cả 2 chức năng:
1. Phát video stream trực tiếp từ camera Raspberry Pi lên cổng 5000 (URL: http://<ip_cua_pi>:5000/video_feed)
2. Gửi cảnh báo té ngã lên Firebase Realtime Database (node "alerts") và Push Notification đến điện thoại.

Cài đặt thư viện cần thiết trên Raspberry Pi:
    pip install opencv-python flask firebase-admin

Chạy script:
    python raspberry_pi_camera_server.py
"""

import os
import time
from pathlib import Path
from flask import Flask, Response, jsonify
import cv2

import firebase_admin
from firebase_admin import credentials, db, firestore, messaging

app = Flask(__name__)

# ==================== CẤU HÌNH FIREBASE ====================
BASE_DIR = Path(__file__).resolve().parent
DATABASE_URL = "https://fall-detection-iot-1be15-default-rtdb.asia-southeast1.firebasedatabase.app"
OWNER_UID = os.environ.get("OWNER_UID", "TYO3uLXTuiRV1Ykz0ki9iJZNYn63")


def resolve_credential_path():
    for env_key in ("GOOGLE_APPLICATION_CREDENTIALS", "FIREBASE_SERVICE_ACCOUNT"):
        env_val = os.environ.get(env_key, "").strip()
        if env_val and os.path.exists(env_val):
            return env_val
    local_key = BASE_DIR / "serviceAccountKey.json"
    if local_key.exists():
        return str(local_key)
    for fallback in (
        Path(r"D:\dowload\fall-detection-iot-1be15-firebase-adminsdk-fbsvc-46568779fc.json"),
        Path.home() / "Downloads" / "fall-detection-iot-1be15-firebase-adminsdk-fbsvc-46568779fc.json",
    ):
        if fallback.exists():
            return str(fallback)
    return str(local_key)


CREDENTIAL_PATH = resolve_credential_path()

# Mã camera này phải trùng với ID camera trong ứng dụng (CAM-01..CAM-10).
CAMERA_ID = os.environ.get("CAMERA_ID", "CAM-01")
FALL_ALERT_CHANNEL_ID = "fall-alerts-alarm-v1"
FALL_ALERT_VIBRATION_MS = [0, 450, 150, 450, 150, 700, 150, 450, 150, 700]


def init_firebase():
    try:
        firebase_admin.get_app()
    except ValueError:
        cred_path = resolve_credential_path()
        if os.path.exists(cred_path):
            firebase_admin.initialize_app(
                credentials.Certificate(cred_path),
                {"databaseURL": DATABASE_URL},
            )
        else:
            print(f"[CẢNH BÁO] Không tìm thấy file {cred_path}. Hãy đặt serviceAccountKey.json cùng thư mục hoặc đặt GOOGLE_APPLICATION_CREDENTIALS.")


def collect_authorized_uids(client):
    uids = set()
    try:
        access_snap = client.document("cameraAccess/CAM").get()
        if access_snap.exists:
            data = access_snap.to_dict() or {}
            owner_uid = data.get("ownerUid")
            if isinstance(owner_uid, str) and owner_uid.strip():
                uids.add(owner_uid.strip())
            members = data.get("members") or {}
            if isinstance(members, dict):
                for key, member in members.items():
                    if isinstance(member, dict) and member.get("status") == "active":
                        member_uid = member.get("uid") or key
                        if isinstance(member_uid, str) and member_uid.strip():
                            uids.add(member_uid.strip())
    except Exception as e:
        print(f"[FCM] Không đọc được cameraAccess/CAM ({type(e).__name__}), dùng OWNER_UID mặc định.")
    if not uids and OWNER_UID:
        uids.add(OWNER_UID)
    return list(uids)


def send_fall_push(camera_id, alert_key=None, confidence=None):
    init_firebase()
    client = firestore.client()
    uids = collect_authorized_uids(client)
    if not uids:
        return 0

    try:
        token_entries = []
        seen_tokens = set()
        for uid in uids:
            for doc in client.collection(f"users/{uid}/pushTokens").stream():
                token = (doc.to_dict() or {}).get("token")
                if isinstance(token, str) and token.strip() and token.strip() not in seen_tokens:
                    seen_tokens.add(token.strip())
                    token_entries.append((token.strip(), doc.reference))

        if not token_entries:
            print("[FCM] Không có token đã đăng ký cho tài khoản chủ/thành viên. Hãy mở app, cấp quyền thông báo và đăng nhập lại.")
            return 0

        conf_text = f" ({round(max(0.0, min(1.0, float(confidence))) * 100)}%)" if confidence is not None else ""
        sent = 0
        for token, doc_ref in token_entries:
            message = messaging.Message(
                token=token,
                notification=messaging.Notification(
                    title="🚨 CẢNH BÁO TÉ NGÃ KHẨN CẤP!",
                    body=f"Camera {camera_id} phát hiện té ngã{conf_text}. Kiểm tra ngay!",
                ),
                data={
                    "type": "fall_alert",
                    "alertId": str(alert_key or ""),
                    "eventId": str(alert_key or ""),
                    "cameraId": str(camera_id),
                },
                android=messaging.AndroidConfig(
                    priority="high",
                    ttl=120,
                    notification=messaging.AndroidNotification(
                        channel_id=FALL_ALERT_CHANNEL_ID,
                        priority="max",
                        sound="fall_alarm",
                        tag=f"fall_{alert_key}" if alert_key else None,
                        color="#D34032",
                        visibility="public",
                        default_sound=False,
                        default_vibrate_timings=False,
                        vibrate_timings_millis=FALL_ALERT_VIBRATION_MS,
                    ),
                ),
                apns=messaging.APNSConfig(
                    headers={"apns-priority": "10"},
                    payload=messaging.APNSPayload(
                        aps=messaging.Aps(sound="fall_alarm.wav", content_available=True)
                    ),
                ),
            )
            try:
                messaging.send(message)
                sent += 1
            except (messaging.UnregisteredError, ValueError):
                try:
                    doc_ref.delete()
                except Exception:
                    pass
                print("[FCM] Đã xóa token không còn hiệu lực.")
            except Exception as e:
                code = getattr(e, "code", type(e).__name__)
                print(f"[FCM] Không gửi được thông báo tới một thiết bị ({code}).")
        print(f"[FCM] Đã gửi cảnh báo camera {camera_id} tới {sent}/{len(token_entries)} thiết bị.")
        return sent
    except Exception as e:
        code = getattr(e, "code", type(e).__name__)
        print(f"[FCM] Không truy cập/gửi được push token ({code}).")
        return 0


def send_fall_alert(camera_id=CAMERA_ID, confidence=0.96):
    init_firebase()
    alert = {
        "camera_id": camera_id,
        "event_type": "fall_detected",
        "confidence": float(confidence),
        "status": "pending",
        "acknowledged": False,
        "timestamp": {".sv": "timestamp"},
    }
    result = db.reference("alerts").push(alert)
    print(f"[FIREBASE RTDB] Đã gửi cảnh báo té ngã từ {camera_id}: {result.key}")
    try:
        send_fall_push(camera_id, alert_key=result.key, confidence=confidence)
    except Exception as e:
        print("[FCM] Lỗi:", e)
    return result.key


# ==================== PHÁT VIDEO STREAM TỪ CAMERA ====================
# Khởi tạo camera (0: camera mặc định trên Raspberry Pi hoặc USB Webcam)
camera = cv2.VideoCapture(0)
camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
camera.set(cv2.CAP_PROP_FPS, 25)


def generate_camera_frames():
    while True:
        success, frame = camera.read()
        if not success:
            time.sleep(0.05)
            continue

        # Nén frame ảnh sang định dạng JPEG
        ret, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 75])
        if not ret:
            continue

        frame_bytes = buffer.tobytes()
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')


@app.route('/')
def index():
    """Trang chủ hiển thị trực tiếp video camera cho trình duyệt & WebView trên App"""
    return """
    <!DOCTYPE html>
    <html>
    <head>
        <title>Raspberry Pi AI Camera Stream</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { background: #0F172A; display: flex; align-items: center; justify-content: center; height: 100vh; overflow: hidden; }
            img { width: 100%; height: 100%; object-fit: contain; }
        </style>
    </head>
    <body>
        <img src="/video_feed" />
    </body>
    </html>
    """


@app.route('/stream')
@app.route('/video_feed')
def video_feed():
    """Endpoint phát trực tiếp luồng video cho ứng dụng điện thoại (hỗ trợ cả /stream và /video_feed)"""
    return Response(generate_camera_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')


@app.route('/snapshot')
def snapshot():
    """Endpoint chụp 1 ảnh tĩnh tức thì"""
    success, frame = camera.read()
    if not success:
        return "Camera error", 500
    ret, buffer = cv2.imencode('.jpg', frame)
    return Response(buffer.tobytes(), mimetype='image/jpeg')


@app.route('/trigger-alert')
def trigger_alert():
    """Endpoint thử nghiệm kích hoạt báo động té ngã từ web"""
    key = send_fall_alert(CAMERA_ID, 0.98)
    return jsonify({"success": True, "alert_key": key, "camera_id": CAMERA_ID})


if __name__ == '__main__':
    init_firebase()
    print(f"🚀 Raspberry Pi AI Camera đang chạy tại: http://0.0.0.0:5000/video_feed")
    print(f"📡 Camera ID: {CAMERA_ID}")
    # Chạy trên tất cả IP LAN
    app.run(host='0.0.0.0', port=5000, debug=False, threaded=True)
