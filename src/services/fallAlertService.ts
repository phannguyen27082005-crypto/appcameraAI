import * as Notifications from 'expo-notifications';
import { getDatabase, ref, onValue } from 'firebase/database';
// Import biến app Firebase đã khởi tạo từ thư mục src/config của bạn
import { app } from '../config/firebase'; 

// Cấu hình cho phép hiện banner và phát tiếng kể cả khi đang mở app
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export const startListeningFallAlerts = async () => {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') {
    console.log('Chưa cấp quyền thông báo');
    return;
  }

  const db = getDatabase(app);
  const alertRef = ref(db, 'fall_status');

  onValue(alertRef, async (snapshot) => {
    const data = snapshot.val();
    if (data && data.is_fall === true) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'CẢNH BÁO TÉ NGÃ KHẨN CẤP!',
          body: `Phát hiện té ngã tại ${data.location || 'Phòng khách'}. Kiểm tra ngay!`,
          sound: 'default',
        },
        trigger: null, // Hiển thị ngay lập tức
      });
    }
  });
};
