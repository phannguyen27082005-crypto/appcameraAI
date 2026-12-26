# FallGuard: LiveKit native và triển khai máy chủ riêng

## Những gì đã tích hợp

Ứng dụng Expo SDK 58 dùng `@livekit/react-native` + WebRTC native, không dùng WebView cho màn Camera. Chỉ subscribe video `fallguard-camera` của `raspberry-camera-ai`, room cố định `fallguard-cam01`. Không bật camera/microphone của điện thoại. Chỉ báo trực tuyến khi số `framesDecoded` tăng; nếu không có khung hình mới trong 15 giây sẽ báo mất hình. Bấm Kết nối lại lấy token mới. Chuyển tab hoặc chạy nền sẽ ngắt room.

Camera: xem trực tiếp và gọi người thân. Tài khoản: chủ camera có thể tạo link/mã chia sẻ dùng một lần, hết hạn sau 24 giờ; người nhận đăng nhập Firebase để nhận quyền. Chủ vẫn có thể duyệt yêu cầu cũ và thu hồi quyền. Link/mã không chứa URL video hoặc LiveKit token. Màn Camera không yêu cầu IP LAN, Tailscale hay port 5000. Các component LAN cũ còn trong source để tham khảo, không thuộc luồng xem Cloud chính.

Đăng nhập/đăng ký chỉ chấp nhận Firebase thật; lỗi Firebase không còn tạo phiên đăng nhập cục bộ hay UID giả. Không lưu mật khẩu đăng ký mới vào AsyncStorage. Tài khoản cũ chỉ từng tồn tại trên thiết bị cần đăng ký Firebase.

Màn Camera hiển thị 10 vị trí CAM-01 đến CAM-10 và cho phép bấm vào bất kỳ camera nào để mở trình xem trực tiếp LiveKit tương ứng (`fallguard-cam01`..`fallguard-cam10`, publisher `raspberry-camera-ai` hoặc `raspberry-camera-ai-XX`, track `fallguard-camera`). Hiện chỉ CAM-01 có camera thật đang phát; CAM-02 đến CAM-10 ở trạng thái chờ thiết bị kết nối, khi có publisher sẽ hiển thị video trực tiếp ngay.

## Chẩn đoán push té ngã trên Android

- `app.json` dùng package `com.fallguard.app`; `google-services.json` có cả client cũ `com.example.fall_guard_app` và client khớp `com.fallguard.app`. Android Google Services plugin chọn client theo package nên không cần xóa client cũ. `firebase.ts` phải dùng sender ID `93187447057` của project này.
- Kênh thông báo khẩn cấp mới là `fall-alerts-alarm-v1` dùng âm thanh `./assets/sounds/fall_alarm.wav` (`AudioUsage.ALARM`, rung liên hồi). Thay đổi âm thanh custom cần build lại APK/Development Build để đóng gói vào Android `res/raw`.
- Người dùng phải đăng nhập, cấp quyền Android notifications và đăng ký FCM token. Màn Thông báo trong development build có nút **Kiểm tra và đăng ký lại FCM** và các nút thử chuông/thông báo nền sau 5 giây.
- Raspberry Pi gửi cảnh báo RTDB `/alerts` và push trực tiếp tới token trong `users/{OWNER_UID}/pushTokens`; đường gửi này chỉ gửi cho tài khoản chủ. Token của tài khoản Firebase khác cần backend worker bên dưới và phải có quyền camera active.
- `livekit-server.js` cũng chạy FCM worker cho chủ sở hữu và thành viên đang active. Lệnh `npm run server` chỉ chạy API mock cũ; lệnh đó không chạy worker. Dùng `npm run dev:livekit` hoặc `npm run server:livekit` với Firebase Admin credentials hợp lệ.
- Log `[FCM]` trên Pi/backend sẽ chỉ ra khi không tìm thấy token hoặc Firebase từ chối gửi. Khi app mở, listener RTDB còn có thể hiện cảnh báo cục bộ; thông báo khi app chạy nền/đóng cần ít nhất một luồng FCM phía máy chủ hoạt động.

## Cập nhật 16/12/2026: kết nối LiveKit và APK chạy thử

- Đã kiểm tra LiveKit thật: room `fallguard-cam01`, publisher `raspberry-camera-ai`, track `fallguard-camera`; nhận và giải mã 10 frame 640×480 bằng Python RTC SDK trên máy tính. Chưa dùng kết quả này để kết luận APK đã hiển thị video trên điện thoại.
- Pi của người dùng đang chạy Raspberry Pi OS ARM64 và camera CSI/Picamera2 đã publish. Không chạy thêm một publisher cùng identity hoặc mở camera bằng script OpenCV cũ vì có thể ngắt phiên đang hoạt động.
- Backend được chạy trên máy Windows tại cổng 5001. Quick Tunnel của Cloudflare trả URL không phân giải được DNS khi kiểm tra; dùng localhost.run làm tunnel HTTPS thử nghiệm thay thế. API vẫn yêu cầu Firebase ID token và kiểm tra quyền; video đi qua LiveKit, không qua HTTP tunnel.
- Màn Camera có **Cài đặt kết nối**: nhập HTTPS origin, kiểm tra `/health` không gửi token, rồi lưu trên thiết bị. Chỉ dùng địa chỉ máy chủ tin cậy; sau khi lưu app gửi thông tin xác thực Firebase tới origin đã chọn. Trở lại Camera sẽ tạo phiên xem mới. Kiểm tra health thành công không chứng minh camera đang phát hoặc người dùng có quyền.

Chạy trên Windows từ thư mục dự án (cần `server/.env`, Node và OpenSSH):

```powershell
npm run dev:livekit
```

Lệnh khởi động backend/tunnel ẩn, kiểm tra HTTPS rồi cập nhật **chỉ** `EXPO_PUBLIC_LIVEKIT_API_URL` trong `.env.local`. Log, PID và URL được lưu trong `.local/` (không đưa vào Git/EAS). Chạy lại sẽ dùng phiên tunnel còn hoạt động. Nếu tunnel đổi URL, nhập URL mới vào **Cài đặt kết nối** trên APK mới; APK cũ chưa có màn này cần cài lại một lần. Dịch vụ miễn phí có thể đổi tên miền và giới hạn tốc độ; máy tính phải bật và có mạng. Đây không phải cấu hình vận hành 24/7.

Cloudflare vẫn là tùy chọn nếu DNS của Quick Tunnel hoạt động:

```powershell
powershell -NoProfile -File scripts/start-livekit-demo.ps1 -Provider Cloudflare -CloudflaredPath C:\tools\cloudflared.exe
```

Project EAS đã liên kết là `@nguyen2005/fallguard`. Profile `preview` lấy ba biến public từ môi trường EAS `preview` (không lấy `.env.local`). Profile này dùng `credentials.json` cục bộ trỏ tới keystore thử nghiệm trong `.local/` để giữ chữ ký của APK local trước đó. Hai tệp này bị ignore; máy khác cần được cấp signing credentials hợp lệ trước khi build. Không dùng khóa thử nghiệm này cho bản production. Profile production không đổi.

## Trạng thái kiểm tra thực tế ngày 11/12/2026

- Đã đọc Firestore mặc định: collection hiện có là `users`; rules triển khai cho phép user đọc hồ sơ riêng và quản lý pushTokens của chính mình, các đường dẫn khác mặc định bị từ chối.
- Đã khởi tạo chủ sở hữu từ email `phannguyen27082005@gmail.com` bằng Firebase Admin trong `cameraAccess/CAM`. Đã kiểm tra chủ có quyền, UID chưa cấp quyền bị từ chối.
- `CAM` là khóa document nội bộ giữ tương thích; API/UI sử dụng `CAM-01`, backend chấp nhận alias `CAM` cho bản cũ.
- Không tạo database phụ, không nâng Firebase lên Blaze, không triển khai lại rules. `default.firestore.rules` là bản phản ánh rules hiện tại với deny ACL tường minh; không áp dụng `access.firestore.rules` cũ vào database mặc định vì sẽ chặn toàn bộ dữ liệu.
- Rules hiện tại không cho app ghi hồ sơ `users`. Firebase Auth vẫn đăng ký được và giữ displayName; việc lưu hồ sơ Firestore/contacts cần cấu hình rules riêng trước khi dùng các chức năng đó. Không mở quyền ghi toàn database để xử lý việc này.
- URL HTTPS cũ trong `.env.local` không truy cập được khi kiểm tra. Chưa triển khai lên VPS, chưa chạy Gradle/Xcode/EAS native build và chưa xác nhận video trên điện thoại thật.

## Backend trên VPS (không cần Firebase Functions/Blaze)

Backend hiện có: `livekit-server.js`; không triển khai `server.js` cũ. Firebase Admin xác thực ID token và revoked sessions; UID từ token, không lấy UID/room từ client. Token LiveKit 120 giây, chỉ roomJoin/canSubscribe, không publish audio/video/data. Quyền nằm trong Firestore mặc định, chỉ Admin truy cập.

VPS cần Docker Compose và domain trỏ DNS tới IP máy chủ. Mở 80/443 cho Caddy HTTPS, không mở 5000 hoặc 5001 ra Internet. Chi phí VPS/domain/LiveKit tách khỏi gói Firebase Spark; vẫn chịu quota Firebase.

1. Đưa source và lockfile lên `/opt/fallguard` (không đưa `.env` hoặc khóa vào Git).
2. Đặt service account đúng Firebase project ở `/opt/fallguard-secrets/firebase-admin.json`, chỉ cấp quyền IAM cần thiết cho Auth/Firestore. Không copy khóa vào frontend. Container chạy UID/GID 1000; đặt quyền file để user này đọc được (ví dụ `sudo chown root:1000 /opt/fallguard-secrets/firebase-admin.json` và `sudo chmod 640 /opt/fallguard-secrets/firebase-admin.json`).
3. Copy `server/deployment.env.example` thành `server/.env` trên VPS; điền LiveKit API key/secret, `API_DOMAIN`, đường dẫn khóa. Không gửi các bí mật này vào chat.
4. Chạy từ thư mục gốc:

```sh
docker compose --env-file server/.env -f server/compose.yaml up -d --build
docker compose --env-file server/.env -f server/compose.yaml logs --tail=80 api
curl https://YOUR_API_DOMAIN/health
```

Health chỉ chứng minh HTTP sống, không chứng minh xem được camera. Thử `/api/livekit/viewer-token` với Firebase ID token thật và kiểm tra video trên thiết bị theo bảng bên dưới. Native HTTP không cần CORS trình duyệt. Caddy tự cấp HTTPS khi DNS/80/443 hợp lệ.

Thu hồi: transaction đổi revision, gọi removeParticipant ngay, worker kiểm tra mỗi 5 giây; client kiểm tra quyền mỗi 15 giây. Nếu mạng/Admin API lỗi thì ngắt có thể trễ; API trả `disconnectPending` và worker thử lại. Token hết hạn không tự ngắt room đang xem, nên phải giữ worker chạy liên tục. Worker bỏ qua publisher và không đọc Firestore khi không có viewer thuộc ứng dụng. Theo dõi quota khi có nhiều người xem.

## Cài dependencies và cấu hình app

Dùng Node 24.12 trở lên. Dependencies đã có trong package.json/lockfile:

```powershell
npm ci
# Chỉ cần nếu tự tích hợp lại từ source cũ:
npx expo install @livekit/react-native @livekit/react-native-webrtc @livekit/react-native-expo-plugin @config-plugins/react-native-webrtc livekit-client expo-dev-client
```

`app.json` đã có cả hai LiveKit/WebRTC plugin. Không tạo/sửa thư mục ios/android bằng tay. `eas.json` có development, preview (APK), production (AAB). Kiểm tra `com.fallguard.app` là application ID bạn muốn giữ trước bản phát hành đầu tiên.

Trong `.env.local` đặt `EXPO_PUBLIC_LIVEKIT_API_URL=https://YOUR_API_DOMAIN`, giữ Firebase public web config đúng project. Đây là URL HTTPS backend, không phải wss LiveKit. Trên EAS cấu hình cùng ba biến public (`EXPO_PUBLIC_LIVEKIT_API_URL`, `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_APP_ID`) cho môi trường build tương ứng; `.env.local` không được upload vì .easignore. Không đặt LiveKit API Secret/service account vào EAS env của ứng dụng. Đổi URL yêu cầu reload Metro hoặc build lại APK.

## Development Build và APK

```powershell
npx eas-cli@latest login --browser
npx eas-cli@latest init
npx eas-cli@latest build --platform android --profile development
npx expo start --dev-client --clear
# Nếu điện thoại không truy cập được Metro LAN:
npx expo start --dev-client --tunnel
# APK độc lập, không cần Metro:
npx eas-cli@latest build --platform android --profile preview
# iPhone thật cần signing và đăng ký thiết bị Apple:
npx eas-cli@latest build --platform ios --profile development
```

Cài APK bằng liên kết EAS trên điện thoại. Không mở bằng Expo Go. Build native là bước cần thiết để xác nhận tương thích WebRTC với RN 0.88; export JS và typecheck không thay thế Gradle/Xcode.

## Kiểm thử trên thiết bị thật

| Tình huống | Kết quả phải đạt |
| --- | --- |
| Chủ đăng nhập, Pi đang publish | Chọn đúng publisher/track, nhìn thấy hình động; trực tuyến chỉ sau frame giải mã |
| Firebase mới, chưa được duyệt | Không có token xem; có nút gửi yêu cầu trong Tài khoản |
| Chủ duyệt yêu cầu | Người nhận kết nối lại và xem được; danh sách camera cập nhật trong khoảng 15 giây |
| Chủ từ chối hoặc thu hồi | Token mới trả 403; phiên đang xem bị ngắt; Pi tiếp tục publish |
| Chủ chia sẻ mã/link | Người nhận đã đăng nhập nhận quyền một lần; dùng lại hoặc mã hết hạn bị từ chối; chủ có thể thu hồi |
| Dùng lại token trước khi thu hồi | Revision cũ bị worker ngắt, kể cả sau khi được cấp quyền lại |
| Pi dừng phát / track khác tên | Không báo trực tuyến giả; báo ngoại tuyến/chờ hình |
| Chuyển Wi-Fi sang 4G/5G | SDK thử nối lại; nếu ngắt hẳn, nút Kết nối lại lấy token mới |
| Ra nền / đổi tab / đăng xuất | Ngắt room; trở lại lấy phiên mới |
| Camera/microphone của điện thoại | Không publish; viewer token cũng cấm publish |
| Sửa UID/room hoặc tự ghi cameraAccess từ client | Bị từ chối, không tự cấp quyền |

Kiểm tra tự động:

```powershell
npx expo lint
npx tsc --noEmit
npm run test:livekit
npm run test:app
npx expo export --platform android --platform ios --output-dir dist/livekit-native-check
```

Tests backend mô phỏng Firebase verifier/ACL nhưng kiểm tra HTTP và chữ ký JWT; tests WebView cũ không phải bằng chứng native video chạy. Không dùng kết quả tests để tuyên bố camera thật đã thành công.

Nguồn: [LiveKit Expo SDK](https://docs.livekit.io/transport/sdk-platforms/expo/), [Expo APK](https://docs.expo.dev/build-reference/apk/), [EAS profiles](https://docs.expo.dev/build/eas-json/), [Firestore quota](https://firebase.google.com/docs/firestore/pricing), [Caddy HTTPS](https://caddyserver.com/docs/quick-starts/reverse-proxy).
