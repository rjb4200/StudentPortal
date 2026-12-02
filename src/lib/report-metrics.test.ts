import { describe, expect, it } from 'vitest';
import { getShiftKey } from '@/lib/shift-rotation';
import {
  classWindowsReport,
  evaluationSummary,
  hoursByClass,
  lookaheadCoverage,
  registrySnapshot,
  rosterSnapshot,
  summarizeActivity,
  type ClassInfo,
  type ClassWindowRow,
  type ReportScheduleRow,
} from '@/lib/report-metrics';

const emtClass: ClassInfo = {
  id: 'class-1',
  name: 'EMT-B Fall 2026',
  level: 'B',
  siteName: 'Winchester Fire',
  instructorName: 'Instructor Smith',
};

function row(overrides: Partial<ReportScheduleRow> & Pick<ReportScheduleRow, 'date' | 'student_id'>): ReportScheduleRow {
  return {
    status: 'approved',
    start_time: '7:00 AM',
    end_time: '1:00 PM',
    shift_type: 'custom',
    student: { training_class: emtClass },
    ...overrides,
  };
}

describe('summarizeActivity', () => {
  it('counts only approved in-range shifts and reports cancellations', () => {
    const schedules: ReportScheduleRow[] = [
      row({ date: '2026-11-01', student_id: 'a' }),
      row({ date: '2026-11-02', student_id: 'b', start_time: '7:00 AM', end_time: '7:00 PM' }),
      row({ date: '2026-11-03', student_id: 'c', start_time: '7:00 AM', end_time: '10:00 AM', student: { training_class: null } }),
      row({ date: '2026-11-04', student_id: 'a', status: 'pending' }),
      row({ date: '2026-11-05', student_id: 'a', status: 'cancelled' }),
      row({ date: '2026-10-31', student_id: 'a' }),
      row({ date: '2026-11-06', student_id: 'c', start_time: null, end_time: null, shift_type: 'custom', student: { training_class: null } }),
    ];

    expect(summarizeActivity(schedules, '2026-11-01', '2026-11-30')).toEqual({
      students: 3,
      hours: 21,
      days: 4,
      shifts: 4,
      cancelled: 1,
      excluded: 1,
    });
  });

  it('returns zeroes for a period with no activity', () => {
    expect(summarizeActivity([], '2026-11-01', '2026-11-30')).toEqual({
      students: 0,
      hours: 0,
      days: 0,
      shifts: 0,
      cancelled: 0,
      excluded: 0,
    });
  });
});

describe('hoursByClass', () => {
  it('aggregates by class, counts distinct students and days, and orders by hours', () => {
    const schedules: ReportScheduleRow[] = [
      row({ date: '2026-11-01', student_id: 'a' }),
      row({ date: '2026-11-02', student_id: 'b', start_time: '7:00 AM', end_time: '7:00 PM' }),
      row({ date: '2026-11-03', student_id: 'c', start_time: '7:00 AM', end_time: '10:00 AM', student: { training_class: null } }),
      row({ date: '2026-11-04', student_id: 'a', status: 'pending' }),
      row({ date: '2026-11-05', student_id: 'a', status: 'cancelled' }),
      row({ date: '2026-10-31', student_id: 'a' }),
    ];

    expect(hoursByClass(schedules, '2026-11-01', '2026-11-30')).toEqual([
      {
        classId: 'class-1',
        name: 'EMT-B Fall 2026',
        level: 'B',
        siteName: 'Winchester Fire',
        instructorName: 'Instructor Smith',
        students: 2,
        hours: 18,
        shifts: 2,
        days: 2,
        excluded: 0,
      },
      {
        classId: null,
        name: 'Unassigned',
        level: null,
        siteName: null,
        instructorName: null,
        students: 1,
        hours: 3,
        shifts: 1,
        days: 1,
        excluded: 0,
      },
    ]);
  });

  it('keeps unassigned rows last even when they have the most hours', () => {
    const schedules: ReportScheduleRow[] = [
      row({ date: '2026-11-01', student_id: 'a', start_time: '7:00 AM', end_time: '7:00 PM' }),
      row({ date: '2026-11-02', student_id: 'b', start_time: '7:00 AM', end_time: '8:00 AM', student: { training_class: null } }),
    ];

    const result = hoursByClass(schedules, '2026-11-01', '2026-11-30');
    expect(result.map((entry) => entry.name)).toEqual(['EMT-B Fall 2026', 'Unassigned']);
  });
});

describe('snapshots', () => {
  it('counts roster statuses', () => {
    expect(
      rosterSnapshot([
        { status: 'certified' },
        { status: 'certified' },
        { status: 'pending' },
        { status: 'expired' },
        { status: 'archived' },
      ]),
    ).toEqual({ certified: 2, pending: 1, expired: 1 });
  });

  it('counts only active registry rows and uses the window-based class count', () => {
    expect(
      registrySnapshot({
        trainingSites: [{ status: 'active' }, { status: 'active' }, { status: 'pending' }],
        instructors: [{ status: 'active' }, { status: 'rejected' }],
        activeClasses: 2,
      }),
    ).toEqual({ trainingSites: 2, instructors: 1, classes: 2 });
  });

  it('summarizes evaluations with a one-decimal average', () => {
    expect(
      evaluationSummary([
        { overall_rating: 5, is_flagged: false },
        { overall_rating: 4, is_flagged: true },
        { overall_rating: 5, is_flagged: false },
      ]),
    ).toEqual({ count: 3, averageOverall: 4.7, flagged: 1 });

    expect(evaluationSummary([])).toEqual({ count: 0, averageOverall: null, flagged: 0 });
  });
});

describe('classWindowsReport', () => {
  const classes: ClassWindowRow[] = [
    { id: 'c1', name: 'Fall EMT', level: 'B', siteName: null, instructorName: null, classStartDate: '2026-09-01', rideTimeEndDate: '2026-12-15', status: 'active' },
    { id: 'c2', name: 'Winter EMT', level: null, siteName: null, instructorName: null, classStartDate: '2026-12-10', rideTimeEndDate: '2027-03-01', status: 'active' },
    { id: 'c3', name: 'Ending EMT', level: null, siteName: null, instructorName: null, classStartDate: '2026-08-01', rideTimeEndDate: '2026-12-05', status: 'active' },
    { id: 'c4', name: 'Old EMT', level: null, siteName: null, instructorName: null, classStartDate: '2026-01-01', rideTimeEndDate: '2026-06-01', status: 'archived' },
  ];

  it('defines active classes by ride-time overlap with the report period', () => {
    const summary = classWindowsReport(classes, {
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      todayKey: '2026-12-01',
    });

    expect(summary.active.map((row) => row.name)).toEqual(['Ending EMT', 'Fall EMT']);
  });

  it('lists classes opening and closing within the soon window', () => {
    const summary = classWindowsReport(classes, {
      periodStart: '2026-11-01',
      periodEnd: '2026-11-30',
      todayKey: '2026-12-01',
    });

    expect(summary.openingSoon.map((row) => row.name)).toEqual(['Winter EMT']);
    expect(summary.closingSoon.map((row) => row.name)).toEqual(['Ending EMT', 'Fall EMT']);
  });

  it('excludes archived and rejected classes', () => {
    const summary = classWindowsReport(
      [
        ...classes,
        { id: 'c5', name: 'Rejected EMT', level: null, siteName: null, instructorName: null, classStartDate: '2026-12-02', rideTimeEndDate: '2027-01-01', status: 'rejected' },
      ],
      { periodStart: '2026-11-01', periodEnd: '2026-11-30', todayKey: '2026-12-01' },
    );

    expect(summary.openingSoon.map((row) => row.name)).toEqual(['Winter EMT']);
  });
});

describe('lookaheadCoverage', () => {
  it('reports daily approved coverage, pending requests, blocks, capacity, and class endings', () => {
    const onDutyShift = getShiftKey('2026-11-30');
    const days = lookaheadCoverage({
      lookaheadStart: '2026-11-30',
      lookaheadEnd: '2026-12-06',
      schedules: [
        { date: '2026-11-30', status: 'approved', student_id: 'a' },
        { date: '2026-11-30', status: 'approved', student_id: 'a' },
        { date: '2026-11-30', status: 'approved', student_id: 'b' },
        { date: '2026-11-30', status: 'pending', student_id: 'c' },
        { date: '2026-12-01', status: 'approved', student_id: 'a' },
        { date: '2026-12-01', status: 'pending', student_id: 'd' },
      ],
      blocks: [{ date: '2026-12-02', reason: 'Holiday' }],
      preceptors: [
        { id: 'p1', shift: onDutyShift, is_active: true },
        { id: 'p2', shift: onDutyShift, is_active: false },
      ],
      classes: [{ name: 'EMT-B Fall 2026', ride_time_end_date: '2026-12-05' }],
    });

    expect(days).toHaveLength(7);

    expect(days[0]).toEqual({
      date: '2026-11-30',
      blocked: false,
      blockReason: null,
      approvedStudents: 2,
      pendingRequests: 1,
      preceptorCount: 1,
      overCapacity: true,
      classesEnding: [],
    });

    expect(days[1]).toMatchObject({
      date: '2026-12-01',
      approvedStudents: 1,
      pendingRequests: 1,
      overCapacity: true,
    });

    expect(days[2]).toMatchObject({
      date: '2026-12-02',
      blocked: true,
      blockReason: 'Holiday',
    });

    expect(days[5]).toMatchObject({
      date: '2026-12-05',
      classesEnding: ['EMT-B Fall 2026'],
    });
  });
});
