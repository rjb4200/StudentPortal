export type ScheduleTimeSource = 'explicit' | 'standard' | 'excluded';

export type ScheduleHours = {
  hours: number;
  source: ScheduleTimeSource;
  /** True when the shift could not be converted to hours. */
  excluded: boolean;
};

export type ShiftLike = {
  start_time: string | null | undefined;
  end_time: string | null | undefined;
  shift_type: string | null | undefined;
};

export type StandardWindow = { start: string; end: string; hours: number };

/**
 * Standard ride windows used only when a schedule has no explicit times.
 * Students never work a 24-hour rotation: a normal shift is 12 hours.
 */
export const STANDARD_SHIFT_HOURS = 12;

/** Students may be scheduled only within 07:00–22:00, a maximum span of 15 hours. */
export const MAX_STUDENT_SHIFT_WINDOW = { start: '07:00', end: '22:00', hours: 15 };

export const STANDARD_SHIFT_WINDOWS: Record<'full' | 'day' | 'night', StandardWindow> = {
  full: { start: '07:00', end: '19:00', hours: STANDARD_SHIFT_HOURS },
  day: { start: '07:00', end: '19:00', hours: STANDARD_SHIFT_HOURS },
  night: { start: '10:00', end: '22:00', hours: STANDARD_SHIFT_HOURS },
};

const TWELVE_HOUR = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i;
const TWENTY_FOUR_HOUR = /^(\d{1,2}):(\d{2})$/;
const COMPACT_24 = /^(\d{2})(\d{2})$/;

/** Convert a stored schedule time to minutes after midnight, or null when unparseable. */
export function timeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const text = value.trim().toUpperCase();
  if (!text) return null;

  const twelve = TWELVE_HOUR.exec(text);
  if (twelve) {
    const hour = Number(twelve[1]);
    const minute = Number(twelve[2]);
    if (hour < 1 || hour > 12 || minute > 59) return null;
    const meridiem = twelve[3];
    const normalizedHour = hour % 12 + (meridiem === 'PM' ? 12 : 0);
    return normalizedHour * 60 + minute;
  }

  const compact = COMPACT_24.exec(text);
  if (compact) {
    const hour = Number(compact[1]);
    const minute = Number(compact[2]);
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
  }

  const twentyFour = TWENTY_FOUR_HOUR.exec(text);
  if (twentyFour) {
    const hour = Number(twentyFour[1]);
    const minute = Number(twentyFour[2]);
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
  }

  return null;
}

function shiftTypeWindow(shiftType: string | null | undefined): StandardWindow | null {
  if (shiftType === 'full' || shiftType === 'day' || shiftType === 'night') {
    return STANDARD_SHIFT_WINDOWS[shiftType];
  }
  return null;
}

/**
 * Hours for a schedule. Explicit start/end times always win; otherwise the
 * standard window for the shift type is used. `custom` shifts without times are
 * excluded so the report can disclose them separately.
 */
export function scheduleHours(schedule: ShiftLike): ScheduleHours {
  const start = timeToMinutes(schedule.start_time);
  const end = timeToMinutes(schedule.end_time);

  if (start !== null && end !== null) {
    const minutes = end > start ? end - start : end < start ? end - start + 24 * 60 : 0;
    return { hours: minutes / 60, source: 'explicit', excluded: false };
  }

  const window = shiftTypeWindow(schedule.shift_type);
  if (window) {
    return { hours: window.hours, source: 'standard', excluded: false };
  }

  return { hours: 0, source: 'excluded', excluded: true };
}

/** Total hours and excluded count across a set of schedules. */
export function sumScheduleHours(schedules: ShiftLike[]): { hours: number; excluded: number } {
  let hours = 0;
  let excluded = 0;

  for (const schedule of schedules) {
    const result = scheduleHours(schedule);
    hours += result.hours;
    if (result.excluded) excluded += 1;
  }

  return { hours, excluded };
}
