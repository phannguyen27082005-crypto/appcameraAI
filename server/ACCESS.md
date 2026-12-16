# Phân quyền CAM-01

Hướng dẫn hiện hành nằm trong [README.md](README.md). Backend dùng Firestore **mặc định**, document `cameraAccess/CAM`, không còn yêu cầu database phụ `fallguard-access`.

Chủ sở hữu đã được khởi tạo từ Firebase Auth: `phannguyen27082005@gmail.com`. Không tự gán owner từ email do client gửi; script `init-camera-owner.js` dành riêng cho quản trị server và từ chối ghi đè owner đã có.

Người mới có thể gửi yêu cầu để chủ duyệt, hoặc chủ tạo link/mã chia sẻ dùng một lần, hết hạn sau 24 giờ. Người nhận phải đăng nhập Firebase; backend lấy UID từ ID token, tiêu thụ lời mời trong transaction và chỉ cấp quyền xem cho tài khoản đó. Firestore chỉ lưu hash của mã/token; link không chứa URL video hay LiveKit token. Chủ có thể thu hồi quyền sau khi người nhận vào danh sách thành viên. API mời bằng email vẫn được giữ để tương thích.

Revoke tăng revision, chặn token mới và ngắt phiên bằng LiveKit Admin API. Owner không thể bị thu hồi qua API người xem.

Rules đang triển khai mặc định từ chối cameraAccess. Không dùng file `access.firestore.rules` cũ làm rules cho toàn database mặc định. Khi thay rules sau này phải giữ ACL chỉ dành cho Admin; không thêm wildcard allow ghi toàn database.
