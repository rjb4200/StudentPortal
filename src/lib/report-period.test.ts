import { describe, expect, it } from 'vitest';
import {
  addDays,
  duePeriodFor,
  dueReportFor,
  easternDateKey,
  easternDayEndUtc,
  easternDayStartUtc,
  formatPeriodLabel,
  reportPeriodFor,
  weekdayOf,
} from '@/lib/report-period';

describe('report-period date math', () => {
  it('adds and subtracts days across month and year boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('rejects malformed or impossible date keys', () => {
    expect(() => addDays('2026-13-01', 0)).toThrow();
    expect(() => addDays('2026-02-30', 0)).toThrow();
    expect(() => addDays('not-a-date', 0)).toThrow();
  });

  it('reports the weekday with Sunday as 0', () => {
    expect(weekdayOf('2026-11-29')).toBe(0);
    expect(weekdayOf('2026-11-30')).toBe(1);
    expect(weekdayOf('2026-12-01')).toBe(2);
  });

  it('resolves the Eastern calendar date for an instant near midnight UTC', () => {
    expect(easternDateKey(new Date('2026-12-01T00:30:00Z'))).toBe('2026-11-30');
    expect(easternDateKey(new Date('2026-12-01T04:59:00Z'))).toBe('2026-11-30');
    expect(easternDateKey(new Date('2026-12-01T05:00:00Z'))).toBe('2026-12-01');
  });

  it('converts Eastern day boundaries correctly across DST', () => {
    expect(easternDayStartUtc('2026-03-08')).toBe('2026-03-08T05:00:00.000Z');
    expect(easternDayStartUtc('2026-03-09')).toBe('2026-03-09T04:00:00.000Z');
    expect(easternDayStartUtc('2026-11-01')).toBe('2026-11-01T04:00:00.000Z');
    expect(easternDayStartUtc('2026-11-02')).toBe('2026-11-02T05:00:00.000Z');
    expect(easternDayEndUtc('2026-03-08')).toBe('2026-03-09T04:00:00.000Z');
  });
});

describe('dueReportFor', () => {
  it('is due weekly on a Sunday', () => {
    expect(dueReportFor('2026-11-29')).toBe('weekly');
  });

  it('is due monthly on the first of the month', () => {
    expect(dueReportFor('2026-12-01')).toBe('monthly');
  });

  it('is not due on other days', () => {
    expect(dueReportFor('2026-11-30')).toBeNull();
    expect(dueReportFor('2026-12-02')).toBeNull();
  });

  it('prefers the monthly report when the first is a Sunday', () => {
    expect(weekdayOf('2026-11-01')).toBe(0);
    expect(dueReportFor('2026-11-01')).toBe('monthly');
  });
});

describe('report periods', () => {
  it('builds a weekly recap ending today plus the next seven days', () => {
    expect(reportPeriodFor('weekly', '2026-11-29')).toEqual({
      type: 'weekly',
      periodStart: '2026-11-23',
      periodEnd: '2026-11-29',
      lookaheadStart: '2026-11-30',
      lookaheadEnd: '2026-12-06',
    });
  });

  it('builds a monthly report for the previous calendar month', () => {
    expect(reportPeriodFor('monthly', '2026-12-01')).toEqual({
      type: 'monthly',
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      lookaheadStart: '2026-12-02',
      lookaheadEnd: '2026-12-08',
    });
  });

  it('handles January rolling back into the previous year', () => {
    expect(reportPeriodFor('monthly', '2027-01-01')).toMatchObject({
      periodStart: '2026-12-01',
      periodEnd: '2026-12-31',
    });
  });

  it('handles leap-year February', () => {
    expect(reportPeriodFor('monthly', '2028-03-01')).toMatchObject({
      periodStart: '2028-02-01',
      periodEnd: '2028-02-29',
    });
  });

  it('returns null when no report is due', () => {
    expect(duePeriodFor('2026-11-30')).toBeNull();
  });
});

describe('formatPeriodLabel', () => {
  it('labels a monthly period by month and year', () => {
    expect(formatPeriodLabel(reportPeriodFor('monthly', '2026-12-01'))).toBe('November 2026');
  });

  it('labels a weekly period by its date range', () => {
    expect(formatPeriodLabel(reportPeriodFor('weekly', '2026-11-29'))).toBe('Nov 23 – 29, 2026');
  });
});
