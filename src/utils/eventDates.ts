export function eventDate(timestamp: unknown, fallback = new Date()): Date {
  if (timestamp === null || timestamp === undefined || timestamp === '') return fallback;
  const value = typeof timestamp === 'number' && timestamp < 1e12 ? timestamp * 1000 : timestamp;
  const date = new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? fallback : date;
}

export function dateGroup(rawDate: string | undefined, now = new Date()): string {
  if (!rawDate) return 'Trước đó';
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return 'Trước đó';
  if (date.toDateString() === now.toDateString()) return 'Hôm nay';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return date.toDateString() === yesterday.toDateString() ? 'Hôm qua' : 'Trước đó';
}

export function formatEventTime(rawDate: string | undefined, fallback = ''): string {
  const date = new Date(rawDate || '');
  return Number.isNaN(date.getTime()) ? fallback : date.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function withinDays(rawDate: string, days: number | null, now = new Date()): boolean {
  if (days === null) return true;
  const date = new Date(rawDate);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - days + 1);
  return date >= start && date <= now;
}
