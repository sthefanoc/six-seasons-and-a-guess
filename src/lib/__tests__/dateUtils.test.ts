import { describe, expect, it } from 'vitest';
import {
  EPOCH_DATE_KEY,
  addCalendarDays,
  clampPuzzleDateKey,
  diffCalendarDays,
  formatDisplayDate,
  formatShortDate,
  getAvailablePuzzleDates,
  getCountdownToLocalMidnight,
  getDailyScheduleSlot,
  getLocalDateKey,
  getPuzzleNumberForDate,
  isValidDateKey,
} from '../dateUtils';

describe('dateUtils archive & Dec 01, 2026 epoch schedule', () => {
  it('anchors Study Session #1 at Dec 01, 2026 and Session #19 at Dec 19, 2026 (18 days later)', () => {
    expect(EPOCH_DATE_KEY).toBe('2026-12-01');
    expect(diffCalendarDays('2026-12-01', '2026-12-19')).toBe(18);

    expect(getDailyScheduleSlot('2026-12-01', 2000)).toEqual({
      puzzleNumber: 1,
      candidateIndex: 0,
    });
    expect(getDailyScheduleSlot('2026-12-19', 2000)).toEqual({
      puzzleNumber: 19,
      candidateIndex: 18,
    });
    expect(getPuzzleNumberForDate('2026-12-01')).toBe(1);
    expect(getPuzzleNumberForDate('2026-12-19')).toBe(19);
    // Crosses the year boundary cleanly
    expect(getPuzzleNumberForDate('2027-01-01')).toBe(32);
  });

  it('wraps the schedule index around the candidate pool and floors pre-epoch dates to session #1', () => {
    expect(getDailyScheduleSlot('2026-12-11', 7)).toEqual({
      puzzleNumber: 11,
      candidateIndex: 3,
    });
    // Pre-launch dates never produce a negative index or a session number below 1
    expect(getDailyScheduleSlot('2026-11-30', 7)).toEqual({
      puzzleNumber: 1,
      candidateIndex: 6,
    });
    expect(getPuzzleNumberForDate('2026-01-01')).toBe(1);
  });

  it('lists today plus all prior days back to Dec 01, 2026 in newest-first order', () => {
    const dates = getAvailablePuzzleDates('2026-12-19');
    expect(dates).toHaveLength(19);
    expect(dates[0]).toEqual({
      dateKey: '2026-12-19',
      puzzleNumber: 19,
      isToday: true,
    });
    expect(dates[1]).toEqual({
      dateKey: '2026-12-18',
      puzzleNumber: 18,
      isToday: false,
    });
    expect(dates[18]).toEqual({
      dateKey: '2026-12-01',
      puzzleNumber: 1,
      isToday: false,
    });
  });

  it('returns only today as session #1 when the clock is before the launch epoch', () => {
    expect(getAvailablePuzzleDates('2026-11-20')).toEqual([
      { dateKey: '2026-11-20', puzzleNumber: 1, isToday: true },
    ]);
    expect(getAvailablePuzzleDates('2026-12-01')).toEqual([
      { dateKey: '2026-12-01', puzzleNumber: 1, isToday: true },
    ]);
  });

  it('clamps out-of-range or invalid date keys into [EPOCH_DATE_KEY, todayDateKey]', () => {
    expect(clampPuzzleDateKey('2026-11-30', '2026-12-19')).toBe('2026-12-01');
    expect(clampPuzzleDateKey('2026-01-01', '2026-12-19')).toBe('2026-12-01');
    expect(clampPuzzleDateKey('2026-12-20', '2026-12-19')).toBe('2026-12-19');
    expect(clampPuzzleDateKey('2026-12-10', '2026-12-19')).toBe('2026-12-10');
    expect(clampPuzzleDateKey('2026-02-30', '2026-12-19')).toBe('2026-12-19');
    // Before launch, everything resolves to today
    expect(clampPuzzleDateKey('2026-11-01', '2026-11-20')).toBe('2026-11-20');
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-12-1')).toBe(false);
    expect(isValidDateKey('')).toBe(false);
    expect(isValidDateKey('2026-12-01')).toBe(true);
  });

  it('shifts calendar days cleanly across month and year boundaries', () => {
    expect(addCalendarDays('2026-12-19', -18)).toBe('2026-12-01');
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addCalendarDays('2026-12-01', -1)).toBe('2026-11-30');
    expect(formatDisplayDate('2026-12-01')).toBe('December 1, 2026');
    expect(formatDisplayDate('2011-10-13')).toBe('October 13, 2011');
    expect(formatDisplayDate('not-a-date')).toBe('Unknown');
    expect(formatShortDate('2026-12-01')).toBe('Dec 1, 2026');
    expect(formatShortDate('2026-02-30')).toBe('');
  });

  it('formats local date keys and the countdown to local midnight', () => {
    expect(getLocalDateKey(new Date(2026, 11, 19, 23, 59, 0))).toBe('2026-12-19');
    expect(getLocalDateKey(new Date(2027, 0, 5, 0, 0, 1))).toBe('2027-01-05');
    expect(getCountdownToLocalMidnight(new Date(2026, 11, 19, 22, 30, 15))).toBe(
      '01:29:45',
    );
    expect(getCountdownToLocalMidnight(new Date(2026, 11, 19, 0, 0, 0))).toBe(
      '24:00:00',
    );
  });
});
