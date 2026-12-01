import { describe, expect, test } from 'bun:test';
import { relativeTime } from './relativeTime';

const now = Date.parse('2026-12-01T12:00:00Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('relativeTime', () => {
  test('recent times in words', () => {
    expect(relativeTime(ago(20_000), now)).toBe('just now');
    expect(relativeTime(ago(5 * MIN), now)).toBe('5 min ago');
    expect(relativeTime(ago(3 * HOUR), now)).toBe('3 h ago');
    expect(relativeTime(ago(30 * HOUR), now)).toBe('yesterday');
    expect(relativeTime(ago(4 * DAY), now)).toBe('4 days ago');
  });

  test('older ones as a date, with the year only when it differs', () => {
    expect(relativeTime(ago(20 * DAY), now)).not.toMatch(/ago|2026/);
    expect(relativeTime('2025-03-02T10:00:00Z', now)).toMatch(/2025/);
  });

  test('a time from the future counts as now, an unreadable one as nothing', () => {
    expect(relativeTime(new Date(now + HOUR).toISOString(), now)).toBe('just now');
    expect(relativeTime('nope', now)).toBe('');
  });
});
