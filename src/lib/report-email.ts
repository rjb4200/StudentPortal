import { escHtml } from '@/lib/esc-html';
import { buildEmailHtml } from '@/lib/email-html';
import type {
  ActivitySummary,
  ClassHoursRow,
  ClassWindowRow,
  ClassWindowSummary,
  EvaluationSummary,
  LookaheadDay,
  RegistrySnapshot,
  RosterSnapshot,
} from '@/lib/report-metrics';

export interface EmailContent {
  subject: string;
  html: string;
}

export type WeeklyReportData = {
  periodLabel: string;
  activity: ActivitySummary;
  classes: ClassHoursRow[];
  classWindows: ClassWindowSummary;
  lookahead: LookaheadDay[];
};

export type MonthlyReportData = WeeklyReportData & {
  roster: RosterSnapshot;
  registry: RegistrySnapshot;
  evaluations: EvaluationSummary;
};

const SECTION_TITLE = 'margin:32px 0 10px 0;color:#1C1C1E;font-size:15px;font-weight:800;text-transform:uppercase;letter-spacing:0.08em;';
const TABLE = 'width:100%;border-collapse:collapse;font-size:14px;';
const TH = 'padding:8px 10px;text-align:left;border-bottom:2px solid #1C1C1E;color:#1C1C1E;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;';
const TD = 'padding:9px 10px;border-bottom:1px solid #e5e7eb;color:#374151;vertical-align:top;';
const NUM = 'padding:9px 10px;border-bottom:1px solid #e5e7eb;color:#374151;text-align:right;white-space:nowrap;';

function fmtHours(hours: number): string {
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

function fmtDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function fmtShortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function statGrid(items: { label: string; value: string }[]): string {
  const cells = items
    .map(
      (item) => `<td style="padding:12px 10px;border:1px solid #e5e7eb;border-radius:8px;text-align:center;">
        <div style="color:#6b7280;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;">${escHtml(item.label)}</div>
        <div style="color:#1C1C1E;font-size:24px;font-weight:800;line-height:1.3;">${escHtml(item.value)}</div>
      </td>`,
    )
    .join('<td style="width:10px;"></td>');

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px;"><tr>${cells}</tr></table>`;
}

function activitySection(activity: ActivitySummary): string {
  return `<h2 style="${SECTION_TITLE}">Activity</h2>
    ${statGrid([
      { label: 'Students', value: String(activity.students) },
      { label: 'Hours', value: fmtHours(activity.hours) },
      { label: 'Days covered', value: String(activity.days) },
      { label: 'Shifts', value: String(activity.shifts) },
      { label: 'Cancelled', value: String(activity.cancelled) },
    ])}`;
}

function classesSection(classes: ClassHoursRow[], excluded: number): string {
  if (classes.length === 0) {
    return `<h2 style="${SECTION_TITLE}">Hours by Class</h2>
      <p style="margin:0;color:#6b7280;font-size:14px;">No approved shifts in this period.</p>`;
  }

  const rows = classes
    .map((entry) => {
      const detail = [entry.siteName, entry.instructorName].filter(Boolean).map((part) => escHtml(part as string)).join(' · ');
      return `<tr>
        <td style="${TD}"><strong style="color:#1C1C1E;">${escHtml(entry.name)}</strong>${entry.level ? ` <span style="color:#6b7280;font-size:12px;">Level ${escHtml(entry.level)}</span>` : ''}${detail ? `<br /><span style="color:#6b7280;font-size:12px;">${detail}</span>` : ''}</td>
        <td style="${NUM}">${entry.students}</td>
        <td style="${NUM}">${fmtHours(entry.hours)}</td>
        <td style="${NUM}">${entry.shifts}</td>
        <td style="${NUM}">${entry.days}</td>
      </tr>`;
    })
    .join('');

  const excludedNote =
    excluded > 0
      ? `<p style="margin:8px 0 0 0;color:#6b7280;font-size:12px;">${excluded} approved shift${excluded === 1 ? '' : 's'} without usable times ${excluded === 1 ? 'was' : 'were'} excluded from hours.</p>`
      : '';

  return `<h2 style="${SECTION_TITLE}">Hours by Class</h2>
    <table style="${TABLE}">
      <thead><tr>
        <th style="${TH}">Class</th>
        <th style="${TH}text-align:right;">Students</th>
        <th style="${TH}text-align:right;">Hours</th>
        <th style="${TH}text-align:right;">Shifts</th>
        <th style="${TH}text-align:right;">Days</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${excludedNote}`;
}

function classWindowItem(row: ClassWindowRow, mode: 'active' | 'opening' | 'closing'): string {
  const range =
    mode === 'active'
      ? `${fmtShortDate(row.classStartDate)} – ${fmtShortDate(row.rideTimeEndDate)}`
      : mode === 'opening'
        ? `starts ${fmtShortDate(row.classStartDate)}`
        : `ends ${fmtShortDate(row.rideTimeEndDate)}`;
  const level = row.level ? ` (Level ${escHtml(row.level)})` : '';
  return `<li style="margin:4px 0;color:#374151;font-size:14px;line-height:1.5;"><strong>${escHtml(row.name)}</strong>${level} <span style="color:#6b7280;">· ${escHtml(range)}</span></li>`;
}

function classWindowList(title: string, rows: ClassWindowRow[], mode: 'active' | 'opening' | 'closing'): string {
  const items = rows.length === 0
    ? '<li style="margin:4px 0;color:#6b7280;font-size:14px;">None</li>'
    : rows.map((row) => classWindowItem(row, mode)).join('');

  return `<div style="margin:14px 0 0 0;">
    <div style="color:#1C1C1E;font-size:13px;font-weight:700;">${escHtml(title)} (${rows.length})</div>
    <ul style="margin:4px 0 0 18px;padding:0;">${items}</ul>
  </div>`;
}

function classWindowsSection(summary: ClassWindowSummary): string {
  return `<h2 style="${SECTION_TITLE}">Class Windows</h2>
    ${classWindowList('Active in period', summary.active, 'active')}
    ${classWindowList('Opening soon', summary.openingSoon, 'opening')}
    ${classWindowList('Closing soon', summary.closingSoon, 'closing')}`;
}

function lookaheadNotes(day: LookaheadDay): string {
  const notes: string[] = [];
  if (day.blocked) notes.push(day.blockReason ? `Blocked: ${escHtml(day.blockReason)}` : 'Blocked');
  if (day.overCapacity) notes.push('Over preceptor pool');
  if (day.pendingRequests > 0) notes.push(`${day.pendingRequests} pending`);
  for (const name of day.classesEnding) notes.push(`Class ending: ${escHtml(name)}`);
  return notes.join(' · ');
}

function lookaheadSection(lookahead: LookaheadDay[]): string {
  const rows = lookahead
    .map((day) => {
      const notes = lookaheadNotes(day);
      const coverage = day.blocked ? '—' : String(day.approvedStudents);
      const preceptors = day.blocked ? '—' : String(day.preceptorCount);
      const flag = day.overCapacity ? 'color:#A40104;font-weight:700;' : '';
      return `<tr>
        <td style="${TD}${flag}">${escHtml(fmtDate(day.date))}</td>
        <td style="${NUM}${flag}">${coverage}</td>
        <td style="${NUM}">${preceptors}</td>
        <td style="${TD}${flag}">${notes}</td>
      </tr>`;
    })
    .join('');

  return `<h2 style="${SECTION_TITLE}">Lookahead</h2>
    <table style="${TABLE}">
      <thead><tr>
        <th style="${TH}">Day</th>
        <th style="${TH}text-align:right;">Students</th>
        <th style="${TH}text-align:right;">Preceptors</th>
        <th style="${TH}">Notes</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function monthlySections(data: MonthlyReportData): string {
  const roster = `<h2 style="${SECTION_TITLE}">Roster</h2>
    ${statGrid([
      { label: 'Certified', value: String(data.roster.certified) },
      { label: 'Pending', value: String(data.roster.pending) },
      { label: 'Expired', value: String(data.roster.expired) },
    ])}`;

  const registry = `<h2 style="${SECTION_TITLE}">Registry</h2>
    ${statGrid([
      { label: 'Active TEIs', value: String(data.registry.trainingSites) },
      { label: 'Instructors', value: String(data.registry.instructors) },
      { label: 'Classes', value: String(data.registry.classes) },
    ])}`;

  const evaluations = `<h2 style="${SECTION_TITLE}">Evaluations</h2>
    ${statGrid([
      { label: 'Submitted', value: String(data.evaluations.count) },
      { label: 'Avg rating', value: data.evaluations.averageOverall === null ? '—' : data.evaluations.averageOverall.toFixed(1) },
      { label: 'Flagged', value: String(data.evaluations.flagged) },
    ])}`;

  return roster + registry + evaluations;
}

function disclaimer(): string {
  return `<p style="margin:28px 0 0 0;padding:12px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;color:#6b7280;font-size:12px;line-height:1.6;">
    Hours shown are scheduled hours based on approved shifts and may not reflect verified attendance.
  </p>`;
}

export function buildWeeklyReportEmail(data: WeeklyReportData): EmailContent {
  const body = `<p style="margin:0 auto 4px auto;max-width:520px;color:#6b7280;font-size:14px;line-height:1.6;text-align:center;">${escHtml(data.periodLabel)}</p>
    ${activitySection(data.activity)}
    ${classesSection(data.classes, data.activity.excluded)}
    ${classWindowsSection(data.classWindows)}
    ${lookaheadSection(data.lookahead)}
    ${disclaimer()}`;

  return {
    subject: `WFD EMS Weekly Report — ${data.periodLabel}`,
    html: buildEmailHtml('Weekly Activity Report', body),
  };
}

export function buildMonthlyReportEmail(data: MonthlyReportData): EmailContent {
  const body = `<p style="margin:0 auto 4px auto;max-width:520px;color:#6b7280;font-size:14px;line-height:1.6;text-align:center;">${escHtml(data.periodLabel)}</p>
    ${activitySection(data.activity)}
    ${monthlySections(data)}
    ${classesSection(data.classes, data.activity.excluded)}
    ${classWindowsSection(data.classWindows)}
    ${lookaheadSection(data.lookahead)}
    ${disclaimer()}`;

  return {
    subject: `WFD EMS Monthly Report — ${data.periodLabel}`,
    html: buildEmailHtml('Monthly Activity Report', body),
  };
}
