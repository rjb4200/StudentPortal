import { addDays } from '@/lib/report-period';
import { sumScheduleHours, type ShiftLike } from '@/lib/report-hours';
import { poolForDate, type PreceptorLike } from '@/lib/preceptor-rotation';

export type ClassInfo = {
  id: string;
  name: string;
  level: string | null;
  siteName: string | null;
  instructorName: string | null;
};

export type StudentInfo = {
  training_class: ClassInfo | null;
};

/** A schedule row normalized for reporting. */
export type ReportScheduleRow = ShiftLike & {
  date: string;
  status: string;
  student_id: string;
  student: StudentInfo | null;
};

export type ActivitySummary = {
  students: number;
  hours: number;
  days: number;
  shifts: number;
  cancelled: number;
  excluded: number;
};

export type ClassHoursRow = {
  classId: string | null;
  name: string;
  level: string | null;
  siteName: string | null;
  instructorName: string | null;
  students: number;
  hours: number;
  shifts: number;
  days: number;
  excluded: number;
};

export type RosterSnapshot = {
  certified: number;
  pending: number;
  expired: number;
};

export type RegistrySnapshot = {
  trainingSites: number;
  instructors: number;
  classes: number;
};

export type ClassWindowRow = {
  id: string;
  name: string;
  level: string | null;
  siteName: string | null;
  instructorName: string | null;
  classStartDate: string;
  rideTimeEndDate: string;
  status: string;
};

export type ClassWindowSummary = {
  active: ClassWindowRow[];
  openingSoon: ClassWindowRow[];
  closingSoon: ClassWindowRow[];
};

/** How far ahead "soon to open" and "soon to close" look. */
export const CLASS_WINDOW_SOON_DAYS = 14;

function sortByStart(rows: ClassWindowRow[]): ClassWindowRow[] {
  return [...rows].sort((a, b) => a.classStartDate.localeCompare(b.classStartDate) || a.name.localeCompare(b.name));
}

function sortByEnd(rows: ClassWindowRow[]): ClassWindowRow[] {
  return [...rows].sort((a, b) => a.rideTimeEndDate.localeCompare(b.rideTimeEndDate) || a.name.localeCompare(b.name));
}

/**
 * Class activity is defined by ride-time windows, not registry status.
 * - active: window overlaps the report period
 * - openingSoon: window starts within the next `soonDays` days
 * - closingSoon: window ends within the next `soonDays` days
 */
export function classWindowsReport(
  classes: ClassWindowRow[],
  params: { periodStart: string; periodEnd: string; todayKey: string; soonDays?: number },
): ClassWindowSummary {
  const soonDays = params.soonDays ?? CLASS_WINDOW_SOON_DAYS;
  const soonCutoff = addDays(params.todayKey, soonDays);
  const eligible = classes.filter((row) => row.status !== 'archived' && row.status !== 'rejected');

  return {
    active: sortByStart(
      eligible.filter(
        (row) => row.classStartDate <= params.periodEnd && row.rideTimeEndDate >= params.periodStart,
      ),
    ),
    openingSoon: sortByStart(
      eligible.filter((row) => row.classStartDate > params.todayKey && row.classStartDate <= soonCutoff),
    ),
    closingSoon: sortByEnd(
      eligible.filter((row) => row.rideTimeEndDate >= params.todayKey && row.rideTimeEndDate <= soonCutoff),
    ),
  };
}

export type EvaluationSummary = {
  count: number;
  averageOverall: number | null;
  flagged: number;
};

export type LookaheadDay = {
  date: string;
  blocked: boolean;
  blockReason: string | null;
  approvedStudents: number;
  pendingRequests: number;
  preceptorCount: number;
  overCapacity: boolean;
  classesEnding: string[];
};

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

function classKey(schedule: ReportScheduleRow): string | null {
  return schedule.student?.training_class?.id ?? null;
}

/** Approved activity totals for a period. Days counts distinct dates with at least one approved shift. */
export function summarizeActivity(
  schedules: ReportScheduleRow[],
  periodStart: string,
  periodEnd: string,
): ActivitySummary {
  const inPeriod = schedules.filter((row) => inRange(row.date, periodStart, periodEnd));
  const approved = inPeriod.filter((row) => row.status === 'approved');
  const { hours, excluded } = sumScheduleHours(approved);

  return {
    students: new Set(approved.map((row) => row.student_id)).size,
    hours,
    days: new Set(approved.map((row) => row.date)).size,
    shifts: approved.length,
    cancelled: inPeriod.filter((row) => row.status === 'cancelled').length,
    excluded,
  };
}

/** Approved hours grouped by training class, ordered by hours descending with unassigned last. */
export function hoursByClass(
  schedules: ReportScheduleRow[],
  periodStart: string,
  periodEnd: string,
): ClassHoursRow[] {
  const rows = new Map<string, ClassHoursRow & { studentIds: Set<string>; dates: Set<string> }>();

  for (const schedule of schedules) {
    if (schedule.status !== 'approved' || !inRange(schedule.date, periodStart, periodEnd)) continue;

    const info = schedule.student?.training_class ?? null;
    const key = classKey(schedule) ?? '__unassigned__';
    const existing =
      rows.get(key) ??
      {
        classId: info?.id ?? null,
        name: info?.name ?? 'Unassigned',
        level: info?.level ?? null,
        siteName: info?.siteName ?? null,
        instructorName: info?.instructorName ?? null,
        students: 0,
        hours: 0,
        shifts: 0,
        days: 0,
        excluded: 0,
        studentIds: new Set<string>(),
        dates: new Set<string>(),
      };

    const { hours, excluded } = sumScheduleHours([schedule]);
    existing.hours += hours;
    if (excluded) existing.excluded += 1;
    existing.shifts += 1;
    existing.studentIds.add(schedule.student_id);
    existing.dates.add(schedule.date);
    existing.students = existing.studentIds.size;
    existing.days = existing.dates.size;
    rows.set(key, existing);
  }

  return Array.from(rows.values())
    .map(({ studentIds: _studentIds, dates: _dates, ...row }) => row)
    .sort((a, b) => {
      if (a.classId === null && b.classId !== null) return 1;
      if (b.classId === null && a.classId !== null) return -1;
      if (b.hours !== a.hours) return b.hours - a.hours;
      return a.name.localeCompare(b.name);
    });
}

export function rosterSnapshot(students: { status: string }[]): RosterSnapshot {
  return {
    certified: students.filter((student) => student.status === 'certified').length,
    pending: students.filter((student) => student.status === 'pending').length,
    expired: students.filter((student) => student.status === 'expired').length,
  };
}

export function registrySnapshot(rows: {
  trainingSites: { status: string }[];
  instructors: { status: string }[];
  activeClasses: number;
}): RegistrySnapshot {
  const active = (items: { status: string }[]) => items.filter((item) => item.status === 'active').length;

  return {
    trainingSites: active(rows.trainingSites),
    instructors: active(rows.instructors),
    classes: rows.activeClasses,
  };
}

export function evaluationSummary(evaluations: { overall_rating: number; is_flagged: boolean }[]): EvaluationSummary {
  if (evaluations.length === 0) {
    return { count: 0, averageOverall: null, flagged: 0 };
  }

  const total = evaluations.reduce((sum, evaluation) => sum + evaluation.overall_rating, 0);
  return {
    count: evaluations.length,
    averageOverall: Math.round((total / evaluations.length) * 10) / 10,
    flagged: evaluations.filter((evaluation) => evaluation.is_flagged).length,
  };
}

export type LookaheadInput = {
  lookaheadStart: string;
  lookaheadEnd: string;
  schedules: Pick<ReportScheduleRow, 'date' | 'status' | 'student_id'>[];
  blocks: { date: string; reason: string | null }[];
  preceptors: PreceptorLike[];
  classes: { name: string; ride_time_end_date: string }[];
};

/** Per-day coverage for the lookahead window. */
export function lookaheadCoverage(input: LookaheadInput): LookaheadDay[] {
  const days: LookaheadDay[] = [];
  const blockByDate = new Map(input.blocks.map((block) => [block.date, block.reason]));

  for (let date = input.lookaheadStart; date <= input.lookaheadEnd; date = addDays(date, 1)) {
    const daySchedules = input.schedules.filter((schedule) => schedule.date === date);
    const approved = daySchedules.filter((schedule) => schedule.status === 'approved');
    const approvedStudents = new Set(approved.map((schedule) => schedule.student_id)).size;
    const pendingRequests = daySchedules.filter((schedule) => schedule.status === 'pending').length;
    const preceptorCount = poolForDate(date, input.preceptors).length;

    days.push({
      date,
      blocked: blockByDate.has(date),
      blockReason: blockByDate.get(date) ?? null,
      approvedStudents,
      pendingRequests,
      preceptorCount,
      overCapacity: approvedStudents > preceptorCount,
      classesEnding: input.classes
        .filter((trainingClass) => trainingClass.ride_time_end_date === date)
        .map((trainingClass) => trainingClass.name),
    });
  }

  return days;
}
