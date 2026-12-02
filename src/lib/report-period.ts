export type ReportType = 'weekly' | 'monthly';

export type ReportPeriod = {
  type: ReportType;
  /** First day of the reported period, inclusive (YYYY-MM-DD, Eastern calendar). */
  periodStart: string;
  /** Last day of the reported period, inclusive (YYYY-MM-DD, Eastern calendar). */
  periodEnd: string;
  /** First day of the lookahead window, inclusive (YYYY-MM-DD, Eastern calendar). */
  lookaheadStart: string;
  /** Last day of the lookahead window, inclusive (YYYY-MM-DD, Eastern calendar). */
  lookaheadEnd: string;
};

export const EASTERN_TIME_ZONE = 'America/New_York';

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const match = DATE_KEY.exec(dateKey);
  if (!match) throw new Error(`Invalid date key: ${dateKey}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }
  return { year, month, day };
}

function toDateKey(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

/** Add (or subtract) whole days from a YYYY-MM-DD key, staying in the calendar. */
export function addDays(dateKey: string, days: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

/** Day of week for a date key: 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;

  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour) % 24,
    Number(values.minute),
    Number(values.second),
  );

  return asUtc - instant.getTime();
}

/** The Eastern calendar date (YYYY-MM-DD) for an instant. */
export function easternDateKey(instant: Date, timeZone = EASTERN_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);

  const values: Record<string, string> = {};
  for (const part of parts) values[part.type] = part.value;

  return `${values.year}-${values.month}-${values.day}`;
}

/** UTC instant of local midnight starting an Eastern calendar day. */
export function easternDayStartUtc(dateKey: string, timeZone = EASTERN_TIME_ZONE): string {
  const { year, month, day } = parseDateKey(dateKey);
  const guess = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  const offset = zoneOffsetMs(guess, timeZone);
  return new Date(guess.getTime() - offset).toISOString();
}

/** Exclusive UTC upper bound of an Eastern calendar day (start of the next day). */
export function easternDayEndUtc(dateKey: string, timeZone = EASTERN_TIME_ZONE): string {
  return easternDayStartUtc(addDays(dateKey, 1), timeZone);
}

function formatLongDate(dateKey: string, options: Intl.DateTimeFormatOptions): string {
  const { year, month, day } = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

/** Human label for a report period, e.g. "Nov 24 – 30, 2026" or "November 2026". */
export function formatPeriodLabel(period: Pick<ReportPeriod, 'type' | 'periodStart' | 'periodEnd'>): string {
  if (period.type === 'monthly') {
    return formatLongDate(period.periodStart, { month: 'long', year: 'numeric' });
  }

  const start = formatLongDate(period.periodStart, { month: 'short', day: 'numeric' });
  const startParts = parseDateKey(period.periodStart);
  const endParts = parseDateKey(period.periodEnd);

  if (startParts.year === endParts.year && startParts.month === endParts.month) {
    const endDay = formatLongDate(period.periodEnd, { day: 'numeric' });
    return `${start} – ${endDay}, ${endParts.year}`;
  }

  const end = formatLongDate(period.periodEnd, { month: 'short', day: 'numeric', year: 'numeric' });
  return `${start} – ${end}`;
}

function weeklyPeriod(todayKey: string): ReportPeriod {
  const periodStart = addDays(todayKey, -6);
  return {
    type: 'weekly',
    periodStart,
    periodEnd: todayKey,
    lookaheadStart: addDays(todayKey, 1),
    lookaheadEnd: addDays(todayKey, 7),
  };
}

function monthlyPeriod(todayKey: string): ReportPeriod {
  const { year, month } = parseDateKey(todayKey);
  const previousMonth = month === 1 ? 12 : month - 1;
  const previousYear = month === 1 ? year - 1 : year;
  const periodStart = toDateKey(previousYear, previousMonth, 1);
  // Last day of the previous month = day 1 of this month minus one day.
  const periodEnd = addDays(toDateKey(year, month, 1), -1);

  return {
    type: 'monthly',
    periodStart,
    periodEnd,
    lookaheadStart: addDays(todayKey, 1),
    lookaheadEnd: addDays(todayKey, 7),
  };
}

/**
 * Which report is due for an Eastern calendar date. The monthly report wins on
 * the first of the month even when that day is also a Sunday.
 */
export function dueReportFor(todayKey: string): ReportType | null {
  const { day } = parseDateKey(todayKey);
  if (day === 1) return 'monthly';
  if (weekdayOf(todayKey) === 0) return 'weekly';
  return null;
}

export function reportPeriodFor(type: ReportType, todayKey: string): ReportPeriod {
  return type === 'monthly' ? monthlyPeriod(todayKey) : weeklyPeriod(todayKey);
}

/** Report period due on a date, or null when nothing is due. */
export function duePeriodFor(todayKey: string): ReportPeriod | null {
  const type = dueReportFor(todayKey);
  return type ? reportPeriodFor(type, todayKey) : null;
}
