# FallGuard API contract — native app / Raspberry Pi

Base URL: HTTPS origin của Cloudflare Tunnel, không kèm `/api` hoặc path khác. App đặt origin này trong `EXPO_PUBLIC_LIVEKIT_API_URL`.

Backend chạy trên Raspberry Pi; Tunnel chỉ chuyển API HTTPS. App nhận video trực tiếp từ LiveKit Cloud, không đưa video qua API/Tunnel. Không cần endpoint `/viewer` của bản WebView cũ.

## Quy ước chung

Mọi `/api/livekit/*` yêu cầu `Authorization: Bearer <Firebase ID Token>`; POST dùng `Content-Type: application/json`. ID token do `auth.currentUser.getIdToken()` cấp, không phải UID hoặc LiveKit token. Backend verify Firebase project `fall-detection-iot-1be15`, kiểm tra revoked/disabled, lấy UID từ decoded token. Trả JSON, `Cache-Control: no-store`. Không redirect đến trang đăng nhập/challenge HTML của proxy.

| Method | Path | Chức năng |
| --- | --- | --- |
| GET | /health | HTTP health, không cần đăng nhập |
| GET | /api/livekit/cameras | Camera người dùng được phép xem |
| POST | /api/livekit/viewer-token | Token LiveKit ngắn hạn |
| GET | /api/livekit/access | Quyền hiện tại, danh sách thành viên chỉ dành cho owner |
| POST | /api/livekit/access | Xin quyền / mời / duyệt / từ chối / thu hồi |
| POST | /api/livekit/share-invites | Tạo hoặc nhận lời mời chia sẻ một lần |

## Health

200: `{"status":"ok","service":"fallguard-livekit"}`. Không đồng nghĩa Pi đang publish video hoặc Firebase/LiveKit đều hoạt động.

## Danh sách camera

200 nếu được phép:

```json
{"cameras":[{"id":"CAM-01","roomName":"fallguard-cam01"}]}
```

200 khi chưa có quyền: `{"cameras":[]}`. Không tự cấp quyền cho tài khoản mới.

## Token người xem

POST body:

```json
{"cameraId":"CAM-01"}
```

200 response (token dưới đây chỉ là placeholder để mô tả schema):

```json
{
  "token":"<LIVEKIT_JWT_SIGNED_BY_BACKEND>",
  "serverUrl":"wss://camera-ai-fl2ul0x1.livekit.cloud",
  "cameraId":"CAM-01",
  "roomName":"fallguard-cam01",
  "expiresAt":1796990520
}
```

`expiresAt` là số nguyên Unix **giây**, tại thời điểm cấp +120 giây; giá trị ví dụ không được hardcode. Room/URL phải khớp chính xác. App không gửi room, UID hoặc quyền publish. Backend tự chọn identity duy nhất cho mỗi phiên, có UID + revision quyền. JWT grant: roomJoin=true, canSubscribe=true, room=fallguard-cam01; canPublish=false, canPublishData=false; không có quyền admin.

App chỉ subscribe video có participant identity `raspberry-camera-ai`, track name `fallguard-camera`. Token mới được lấy khi kết nối lại; reconnect ngắn hạn do SDK quản lý. Expiry giới hạn admission, không tự ngắt viewer đang kết nối.

## Đọc quyền

GET không có body/query (API hiện quản lý một camera cố định).

```json
{
  "cameraId":"CAM-01",
  "role":"viewer",
  "status":"pending",
  "members":[]
}
```

`role`: owner | viewer. `viewer` chỉ là nhóm người dùng không phải owner, **không có nghĩa đã được phép xem**; chỉ status=active được cấp token.

`status`: none | pending | invited | active | rejected | revoked | declined. Owner luôn active.

Owner nhận `members` gồm các object:

```json
{"uid":"<FIREBASE_UID>","email":"viewer@example.com","status":"pending","revision":1,"updatedAt":1796990400000}
```

`updatedAt` là Unix **mili giây**; `revision` tăng sau mỗi thay đổi quyền. Không-owner luôn nhận members=[] để tránh lộ thông tin người khác.

## Thay đổi quyền

Mọi POST dùng `cameraId: "CAM-01"` và `action`:

| action | Trường bổ sung | Người thực hiện |
| --- | --- | --- |
| request | Không | Người muốn xem; UID lấy từ ID token |
| invite | email | Owner, backend tra email bằng Admin Auth |
| approve | targetUid | Owner, duyệt yêu cầu pending |
| reject | targetUid | Owner, từ chối pending |
| revoke | targetUid | Owner, thu hồi active/invited |
| accept | Không | Chính người đang được mời |
| decline | Không | Chính người đang được mời |

Ví dụ:

```json
{"cameraId":"CAM-01","action":"request"}
```

```json
{"cameraId":"CAM-01","action":"approve","targetUid":"<FIREBASE_UID>"}
```

200: `{"ok":true,"disconnectPending":false}`. App gọi lại GET access sau mutation. Nếu revoke ghi Firestore thành công nhưng chưa ngắt được LiveKit: trả 200 cùng disconnectPending=true; worker phải tiếp tục thử. Không gửi email tự động khi invite.

Chuyển trạng thái hợp lệ: request từ none/rejected/declined → pending; approve pending → active; reject pending → rejected; invite none/pending/rejected/declined/revoked → invited; accept invited → active; decline invited → declined; revoke active/invited/revoked → revoked. Người bị revoke cần owner mời lại. Không thể revoke owner.

## Chia sẻ bằng link hoặc mã

POST `/api/livekit/share-invites` cần Firebase ID Token.

Chủ camera tạo lời mời:

```json
{"cameraId":"CAM-01","action":"create"}
```

200 response trả mã 10 ký tự, token link ngẫu nhiên 256-bit, và thời hạn Unix mili giây. Chỉ hiển thị secret cho chủ camera lúc tạo; Firestore chỉ lưu SHA-256. Mỗi lời mời có hiệu lực 24 giờ, dùng một lần, tối đa 50 lời mời đang chờ.

```json
{"cameraId":"CAM-01","code":"<10-CHARACTER-CODE>","token":"<RANDOM-LINK-TOKEN>","expiresAt":1797076800000}
```

App tạo deep link `fallguard://share/<token>`. Người nhận mở link trong app hoặc nhập mã trong mục Tài khoản; cả hai cách đều yêu cầu đăng nhập Firebase. Backend dùng UID từ ID token làm người nhận, tiêu thụ lời mời trong transaction và cấp quyền `active` chỉ cho UID đó. Không gửi URL video/LiveKit token trong link. Mã và link là credential bearer cho lần nhận đầu tiên; chủ camera có thể thu hồi quyền sau khi nhận qua `POST /api/livekit/access` với action `revoke`.

Người nhận đổi mã:

```json
{"cameraId":"CAM-01","action":"redeem","code":"<10-CHARACTER-CODE>"}
```

Hoặc đổi token link:

```json
{"cameraId":"CAM-01","action":"redeem","token":"<RANDOM-LINK-TOKEN>"}
```

Chỉ gửi một trong `code` hoặc `token`. Mỗi UID bị giới hạn 10 lần thử trong 10 phút. Link/mã không hợp lệ trả 404, đã dùng trả 409, hết hạn trả 410, vượt giới hạn trả 429.

## Lỗi

Body: `{"error":"ERROR_CODE"}`. Không chứa stack trace/secret.

| HTTP | Ví dụ error |
| --- | --- |
| 400 | INVALID_ACTION, INVALID_EMAIL, INVALID_MEMBER, INVALID_SHARE_CREDENTIAL, OWNER_CANNOT_REDEEM, REQUEST_FAILED |
| 401 | UNAUTHENTICATED |
| 403 | CAMERA_ACCESS_DENIED, OWNER_REQUIRED |
| 404 | CAMERA_NOT_FOUND, SHARE_INVITE_NOT_FOUND, USER_NOT_FOUND |
| 409 | INVALID_ACCESS_STATE, CAMERA_MEMBER_LIMIT, SHARE_INVITE_LIMIT, SHARE_INVITE_USED |
| 410 | SHARE_INVITE_EXPIRED |
| 413 | REQUEST_FAILED (body trên 4 KiB) |
| 429 | TOO_MANY_REQUESTS; Retry-After: 60 |
| 503 | CAMERA_NOT_PROVISIONED, ACCESS_SERVICE_UNAVAILABLE, TOKEN_SERVICE_UNAVAILABLE |

App refresh Firebase ID token một lần khi gặp 401. 403 không được fallback sang stream LAN hoặc dữ liệu giả. Backend hiện giới hạn cấp token 20 lần/UID/phút trên mỗi process.

## Quyền và lưu trữ

Owner đã được khởi tạo từ `phannguyen27082005@gmail.com`. ACL nằm trong Firestore database `(default)`, document `cameraAccess/CAM` (khóa CAM nội bộ, API dùng CAM-01). Giữ đúng document này nếu tái sử dụng `camera-access.js`. Client không được đọc/ghi ACL trực tiếp. `users.role` và cameraId không phải bằng chứng owner.

Backend hiện xác thực/cấp quyền trong transaction, identity `fg|<base64url uid>|<revision>|<uuid>`. Revoke tăng revision, gọi removeParticipant và worker enforce mỗi 5 giây. Worker không đụng publisher. Nếu triển khai backend mới phải duy trì kiểm tra revision để chặn replay token cũ; chỉ rút ngắn TTL không đủ. App kiểm tra access mỗi 15 giây và ngắt nếu mất quyền/không kiểm tra được quyền.

## Phân công và kết nối

Bạn triển khai API trên Pi, secrets chỉ trên Pi, Cloudflare Tunnel HTTPS hoạt động liên tục. Không dùng cấu hình VPS Docker/Caddy trước đó nếu không cần. Phía app dùng LiveKit native và build APK bằng profile preview sau khi nhận origin HTTPS cố định. Không cần cung cấp LiveKit Secret, service account hay mật khẩu Firebase cho phía app.

Gửi lại origin, kết quả GET /health và xác nhận các endpoint trên đã hoạt động. Dùng named tunnel/hostname ổn định để APK không bị hỏng khi URL tạm thay đổi.
