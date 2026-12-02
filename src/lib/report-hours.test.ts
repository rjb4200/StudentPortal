import { describe, expect, it } from 'vitest';
import {
  MAX_STUDENT_SHIFT_WINDOW,
  STANDARD_SHIFT_WINDOWS,
  scheduleHours,
  sumScheduleHours,
  timeToMinutes,
} from '@/lib/report-hours';

describe('timeToMinutes', () => {
  it('parses 12-hour times', () => {
    expect(timeToMinutes('7:00 AM')).toBe(420);
    expect(timeToMinutes('7:00 PM')).toBe(1140);
    expect(timeToMinutes('12:00 AM')).toBe(0);
    expect(timeToMinutes('12:30 PM')).toBe(750);
  });

  it('parses compact and 24-hour times', () => {
    expect(timeToMinutes('0700')).toBe(420);
    expect(timeToMinutes('1900')).toBe(1140);
    expect(timeToMinutes('7:00')).toBe(420);
    expect(timeToMinutes('19:00')).toBe(1140);
  });

  it('rejects unparseable values', () => {
    expect(timeToMinutes(null)).toBeNull();
    expect(timeToMinutes('')).toBeNull();
    expect(timeToMinutes('25:00')).toBeNull();
    expect(timeToMinutes('7:60 AM')).toBeNull();
    expect(timeToMinutes('midnight')).toBeNull();
  });
});

describe('scheduleHours', () => {
  it('prefers explicit times over the shift type', () => {
    expect(scheduleHours({ start_time: '7:00 AM', end_time: '1:00 PM', shift_type: 'full' })).toEqual({
      hours: 6,
      source: 'explicit',
      excluded: false,
    });
  });

  it('treats an overnight shift as crossing midnight', () => {
    expect(scheduleHours({ start_time: '7:00 PM', end_time: '7:00 AM', shift_type: 'custom' })).toEqual({
      hours: 12,
      source: 'explicit',
      excluded: false,
    });
  });

  it('treats an equal start and end as zero hours, never a 24-hour rotation', () => {
    expect(scheduleHours({ start_time: '7:00 AM', end_time: '7:00 AM', shift_type: 'custom' })).toMatchObject({
      hours: 0,
      source: 'explicit',
    });
  });

  it('falls back to a standard 12-hour shift when times are missing', () => {
    expect(scheduleHours({ start_time: null, end_time: null, shift_type: 'full' })).toEqual({
      hours: 12,
      source: 'standard',
      excluded: false,
    });
    expect(scheduleHours({ start_time: null, end_time: null, shift_type: 'day' })).toMatchObject({ hours: 12 });
    expect(scheduleHours({ start_time: null, end_time: null, shift_type: 'night' })).toMatchObject({ hours: 12 });
  });

  it('supports an explicit 07:00–22:00 maximum window', () => {
    expect(scheduleHours({ start_time: '7:00 AM', end_time: '10:00 PM', shift_type: 'custom' })).toMatchObject({
      hours: 15,
    });
  });

  it('keeps every standard fallback window inside the 07:00–22:00 student maximum', () => {
    const maxStart = timeToMinutes(MAX_STUDENT_SHIFT_WINDOW.start);
    const maxEnd = timeToMinutes(MAX_STUDENT_SHIFT_WINDOW.end);

    for (const window of Object.values(STANDARD_SHIFT_WINDOWS)) {
      expect(timeToMinutes(window.start)).toBeGreaterThanOrEqual(maxStart!);
      expect(timeToMinutes(window.end)).toBeLessThanOrEqual(maxEnd!);
      expect(window.hours).toBe(12);
    }
  });

  it('falls back when only one time is present', () => {
    expect(scheduleHours({ start_time: '7:00 AM', end_time: null, shift_type: 'day' })).toMatchObject({
      hours: 12,
      source: 'standard',
    });
  });

  it('excludes custom shifts without usable times', () => {
    expect(scheduleHours({ start_time: null, end_time: null, shift_type: 'custom' })).toEqual({
      hours: 0,
      source: 'excluded',
      excluded: true,
    });
  });

  it('excludes unknown shift types without times', () => {
    expect(scheduleHours({ start_time: null, end_time: null, shift_type: 'weird' })).toMatchObject({
      excluded: true,
    });
  });
});

describe('sumScheduleHours', () => {
  it('totals hours and counts excluded shifts', () => {
    expect(
      sumScheduleHours([
        { start_time: '7:00 AM', end_time: '1:00 PM', shift_type: 'custom' },
        { start_time: null, end_time: null, shift_type: 'day' },
        { start_time: null, end_time: null, shift_type: 'custom' },
      ]),
    ).toEqual({ hours: 18, excluded: 1 });
  });
});
