import AsyncStorage from '@react-native-async-storage/async-storage';
import { AlertEvent, AppNotification } from '../types';

interface Activity {
  events: AlertEvent[];
  notifications: AppNotification[];
}

let pendingWrite: Promise<void> = Promise.resolve();
const storageKey = (userId: string) => `fallguard_activity_v1_${userId}`;

export const activityStorage = {
  async load(userId: string): Promise<Activity> {
    await pendingWrite;
    try {
      const saved = await AsyncStorage.getItem(storageKey(userId));
      const data = saved ? JSON.parse(saved) : {};
      return {
        events: Array.isArray(data.events) ? data.events.filter((item: AlertEvent) => item && typeof item.id === 'string' && typeof item.rawDate === 'string').slice(0, 500) : [],
        notifications: Array.isArray(data.notifications) ? data.notifications.filter((item: AppNotification) => item && typeof item.id === 'string').slice(0, 500) : [],
      };
    } catch {
      return { events: [], notifications: [] };
    }
  },
  save(userId: string, activity: Activity): Promise<void> {
    const data = JSON.stringify({ events: activity.events.slice(0, 500), notifications: activity.notifications.slice(0, 500) });
    const write = pendingWrite.then(() => AsyncStorage.setItem(storageKey(userId), data));
    pendingWrite = write.catch(() => {});
    return write;
  },
};
