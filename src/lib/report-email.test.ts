import { describe, expect, it } from 'vitest';
import { buildMonthlyReportEmail, buildWeeklyReportEmail, type MonthlyReportData, type WeeklyReportData } from '@/lib/report-email';

const weekly: WeeklyReportData = {
  periodLabel: 'Nov 23 – 29, 2026',
  activity: { students: 7, hours: 142.5, days: 5, shifts: 8, cancelled: 2, excluded: 1 },
  classes: [
    {
      classId: 'class-1',
      name: 'EMT-B Fall 2026',
      level: 'B',
      siteName: 'Winchester Fire',
      instructorName: 'Instructor Smith',
      students: 7,
      hours: 142.5,
      shifts: 8,
      days: 5,
      excluded: 1,
    },
    {
      classId: null,
      name: 'Unassigned',
      level: null,
      siteName: null,
      instructorName: null,
      students: 1,
      hours: 6,
      shifts: 1,
      days: 1,
      excluded: 0,
    },
  ],
  lookahead: [
    {
      date: '2026-11-30',
      blocked: false,
      blockReason: null,
      approvedStudents: 3,
      pendingRequests: 1,
      preceptorCount: 2,
      overCapacity: true,
      classesEnding: ['EMT-B Fall 2026'],
    },
    {
      date: '2026-12-01',
      blocked: true,
      blockReason: 'Holiday',
      approvedStudents: 0,
      pendingRequests: 0,
      preceptorCount: 0,
      overCapacity: false,
      classesEnding: [],
    },
  ],
  classWindows: {
    active: [
      {
        id: 'class-1',
        name: 'EMT-B Fall 2026',
        level: 'B',
        siteName: 'Winchester Fire',
        instructorName: 'Instructor Smith',
        classStartDate: '2026-09-01',
        rideTimeEndDate: '2026-12-15',
        status: 'active',
      },
    ],
    openingSoon: [
      {
        id: 'class-2',
        name: 'Winter EMT 2027',
        level: null,
        siteName: null,
        instructorName: null,
        classStartDate: '2026-12-10',
        rideTimeEndDate: '2027-03-01',
        status: 'active',
      },
    ],
    closingSoon: [
      {
        id: 'class-1',
        name: 'EMT-B Fall 2026',
        level: 'B',
        siteName: 'Winchester Fire',
        instructorName: 'Instructor Smith',
        classStartDate: '2026-09-01',
        rideTimeEndDate: '2026-12-05',
        status: 'active',
      },
    ],
  },
};

const monthly: MonthlyReportData = {
  ...weekly,
  periodLabel: 'November 2026',
  roster: { certified: 14, pending: 3, expired: 1 },
  registry: { trainingSites: 3, instructors: 5, classes: 4 },
  evaluations: { count: 11, averageOverall: 4.6, flagged: 1 },
};

describe('buildWeeklyReportEmail', () => {
  it('builds a branded weekly subject and body with every section', () => {
    const { subject, html } = buildWeeklyReportEmail(weekly);

    expect(subject).toBe('WFD EMS Weekly Report — Nov 23 – 29, 2026');
    expect(html).toContain('Weekly Activity Report');
    expect(html).toContain('Nov 23 – 29, 2026');
    expect(html).toContain('Activity');
    expect(html).toContain('Hours by Class');
    expect(html).toContain('Class Windows');
    expect(html).toContain('Active in period');
    expect(html).toContain('Opening soon');
    expect(html).toContain('Winter EMT 2027');
    expect(html).toContain('Closing soon');
    expect(html).toContain('Lookahead');
    expect(html).toContain('EMT-B Fall 2026');
    expect(html).toContain('Instructor Smith');
    expect(html).toContain('Over preceptor pool');
    expect(html).toContain('Class ending: EMT-B Fall 2026');
    expect(html).toContain('Blocked: Holiday');
    expect(html).toContain('scheduled hours');
    expect(html).toContain('excluded from hours');
  });

  it('never renders student names', () => {
    const { html } = buildWeeklyReportEmail(weekly);
    expect(html).not.toContain('Jane Doe');
  });

  it('escapes dynamic class text', () => {
    const { html } = buildWeeklyReportEmail({
      ...weekly,
      classes: [{ ...weekly.classes[0], name: 'Ride <b>Time</b>' }],
    });
    expect(html).toContain('Ride &lt;b&gt;Time&lt;/b&gt;');
    expect(html).not.toContain('Ride <b>Time</b>');
  });
});

describe('buildMonthlyReportEmail', () => {
  it('adds roster, registry, and evaluation sections', () => {
    const { subject, html } = buildMonthlyReportEmail(monthly);

    expect(subject).toBe('WFD EMS Monthly Report — November 2026');
    expect(html).toContain('Monthly Activity Report');
    expect(html).toContain('Roster');
    expect(html).toContain('Certified');
    expect(html).toContain('Registry');
    expect(html).toContain('Active TEIs');
    expect(html).toContain('Evaluations');
    expect(html).toContain('4.6');
    expect(html).toContain('Hours by Class');
    expect(html).toContain('Lookahead');
  });
});
