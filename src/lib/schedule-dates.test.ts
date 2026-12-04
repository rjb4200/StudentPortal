import { describe, expect, it } from 'vitest';
import {
  SHIFT_LEAD_TIME_MESSAGE,
  addDaysToDateString,
  isBeforeEarliestScheduleDate,
  todayInEastern,
  tomorrowInEastern,
} from '@/lib/schedule-dates';

describe('todayInEastern', () => {
  it('uses the Eastern date when UTC has already moved on', () => {
    expect(todayInEastern(new Date('2026-07-17T01:00:00.000Z'))).toBe('2026-07-16');
  });

  it('uses the Eastern date after the Eastern day begins', () => {
    expect(todayInEastern(new Date('2026-07-17T18:00:00.000Z'))).toBe('2026-07-17');
  });
});

describe('tomorrowInEastern', () => {
  it('is the next Eastern date across UTC midnight', () => {
    expect(tomorrowInEastern(new Date('2026-07-17T01:00:00.000Z'))).toBe('2026-07-17');
  });

  it('is the next date after the Eastern day begins', () => {
    expect(tomorrowInEastern(new Date('2026-07-17T18:00:00.000Z'))).toBe('2026-07-18');
  });

  it('rolls over a month end', () => {
    expect(todayInEastern(new Date('2026-01-31T18:00:00.000Z'))).toBe('2026-01-31');
    expect(tomorrowInEastern(new Date('2026-01-31T18:00:00.000Z'))).toBe('2026-02-01');
  });

  it('rolls over a leap day', () => {
    expect(todayInEastern(new Date('2028-02-28T18:00:00.000Z'))).toBe('2028-02-28');
    expect(tomorrowInEastern(new Date('2028-02-28T18:00:00.000Z'))).toBe('2028-02-29');
  });

  it('is exactly one day after the Eastern today', () => {
    const now = new Date('2026-12-31T20:30:00.000Z');
    const tomorrow = new Date(`${tomorrowInEastern(now)}T00:00:00.000Z`);
    const today = new Date(`${todayInEastern(now)}T00:00:00.000Z`);
    expect(tomorrow.getTime() - today.getTime()).toBe(24 * 60 * 60 * 1000);
  });
});

describe('isBeforeEarliestScheduleDate', () => {
  const now = new Date('2026-07-17T18:00:00.000Z');

  it('rejects today', () => {
    expect(isBeforeEarliestScheduleDate('2026-07-17', now)).toBe(true);
  });

  it('rejects earlier dates', () => {
    expect(isBeforeEarliestScheduleDate('2026-07-10', now)).toBe(true);
  });

  it('accepts tomorrow', () => {
    expect(isBeforeEarliestScheduleDate('2026-07-18', now)).toBe(false);
  });

  it('accepts later dates', () => {
    expect(isBeforeEarliestScheduleDate('2026-08-01', now)).toBe(false);
  });
});

describe('SHIFT_LEAD_TIME_MESSAGE', () => {
  it('states the scheduling rule', () => {
    expect(SHIFT_LEAD_TIME_MESSAGE).toBe('Shifts may be scheduled for tomorrow or later.');
  });
});

describe('addDaysToDateString', () => {
  it('advances across a month end without a timezone shift', () => {
    expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('advances across a leap day', () => {
    expect(addDaysToDateString('2028-02-28', 1)).toBe('2028-02-29');
  });
});
