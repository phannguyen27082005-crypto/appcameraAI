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
OWNER_UID = os.environ.get("OWNER_UID", "TJ59FRLP6OalXiY7GnLCdXaqyg83")
CREDENTIAL_PATH = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", str(BASE_DIR / "serviceAccountKey.json"))

# Mã camera này PHẢI trùng với Camera ID bạn đã nhập trong App (Mặc định: CAM 01)
CAMERA_ID = os.environ.get("CAMERA_ID", "CAM 01")

def init_firebase():
    try:
        firebase_admin.get_app()
    except ValueError:
        if os.path.exists(CREDENTIAL_PATH):
            firebase_admin.initialize_app(
                credentials.Certificate(CREDENTIAL_PATH),
                {"databaseURL": DATABASE_URL},
            )
        else:
            print(f"[CẢNH BÁO] Không tìm thấy file {CREDENTIAL_PATH}. Hãy đặt file serviceAccountKey.json cùng thư mục.")

def send_fall_push(camera_id):
    init_firebase()
    if not OWNER_UID:
        return 0

    try:
        token_docs = firestore.client().collection(f"users/{OWNER_UID}/pushTokens").stream()
        sent = 0
        for doc in token_docs:
            token = doc.to_dict().get("token")
            if not token:
                continue
            message = messaging.Message(
                token=token,
                notification=messaging.Notification(
                    title="🚨 CẢNH BÁO TÉ NGÃ!",
                    body=f"Camera {camera_id} phát hiện người ngã. Hãy kiểm tra ngay!",
                ),
            )
            try:
                messaging.send(message)
                sent += 1
            except Exception:
                pass
        return sent
    except Exception as e:
        print("[FCM] Lỗi gửi push token:", e)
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
        send_fall_push(camera_id)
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

