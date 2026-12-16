const test = require('node:test');
const assert = require('node:assert/strict');
const { dateGroup, withinDays, eventDate, formatEventTime } = require('../src/utils/eventDates.ts');

test('groups dates across month and year boundaries using local calendar days', () => {
  const now = new Date(2026, 0, 1, 10);
  assert.equal(dateGroup(new Date(2026, 0, 1, 0).toISOString(), now), 'Hôm nay');
  assert.equal(dateGroup(new Date(2025, 11, 31, 23, 59).toISOString(), now), 'Hôm qua');
  assert.equal(dateGroup(new Date(2025, 11, 30).toISOString(), now), 'Trước đó');
  assert.equal(dateGroup('invalid', now), 'Trước đó');
});

test('seven day range includes the first midnight and excludes older/future events', () => {
  const now = new Date(2026, 11, 11, 14);
  assert.equal(withinDays(new Date(2026, 11, 5).toISOString(), 7, now), true);
  assert.equal(withinDays(new Date(2026, 11, 4, 23, 59).toISOString(), 7, now), false);
  assert.equal(withinDays(new Date(2026, 11, 12).toISOString(), 7, now), false);
  assert.equal(withinDays('invalid', 7, now), false);
  assert.equal(withinDays('invalid', null, now), true);
});

test('accepts Python epoch seconds, Firebase milliseconds, and ISO timestamps', () => {
  const milliseconds = Date.UTC(2026, 11, 11, 7);
  assert.equal(eventDate(milliseconds / 1000).getTime(), milliseconds);
  assert.equal(eventDate(milliseconds).getTime(), milliseconds);
  assert.equal(eventDate(new Date(milliseconds).toISOString()).getTime(), milliseconds);
  const fallback = new Date(milliseconds);
  assert.equal(eventDate(undefined, fallback), fallback);
  assert.equal(eventDate('invalid', fallback), fallback);
  assert.equal(formatEventTime(undefined, 'Vừa xong'), 'Vừa xong');
});
