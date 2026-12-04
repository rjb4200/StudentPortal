export const SCHEDULE_TIME_ZONE = 'America/New_York';

export const SHIFT_LEAD_TIME_MESSAGE = 'Shifts may be scheduled for tomorrow or later.';

function easternDateParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: SCHEDULE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')) };
}

function toDateString(year: number, month: number, day: number) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function todayInEastern(now = new Date()) {
  const { year, month, day } = easternDateParts(now);
  return toDateString(year, month, day);
}

export function tomorrowInEastern(now = new Date()) {
  const { year, month, day } = easternDateParts(now);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  return tomorrow.toISOString().slice(0, 10);
}

export function isBeforeEarliestScheduleDate(date: string, now = new Date()) {
  return date < tomorrowInEastern(now);
}

export function addDaysToDateString(date: string, days: number) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
