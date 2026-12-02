import type { ReportType, ReportPeriod } from '@/lib/report-period';
import { easternDayEndUtc, easternDayStartUtc, formatPeriodLabel, reportPeriodFor } from '@/lib/report-period';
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
import type { PreceptorLike } from '@/lib/preceptor-rotation';
import {
  buildMonthlyReportEmail,
  buildWeeklyReportEmail,
  type EmailContent,
} from '@/lib/report-email';
import type { SendEmailParams } from '@/lib/email';
import { buildReportPdf } from '@/lib/report-pdf';

type ReportContent = EmailContent & Pick<SendEmailParams, 'attachments'>;

export type AdminReportRecipientRow = {
  email: string;
  is_active: boolean;
  notify_weekly_report: boolean;
  notify_monthly_report: boolean;
};

export type DeliveryStatus = 'sent' | 'failed' | 'skipped';

export type ReportDeliveryStore = {
  listSuccessfulRecipients(reportType: ReportType, periodStart: string): Promise<Set<string>>;
  record(entry: {
    reportType: ReportType;
    periodStart: string;
    periodEnd: string;
    recipientEmail: string;
    status: DeliveryStatus;
    error: string | null;
  }): Promise<void>;
};

export type SendReportEmail = (params: {
  to: string;
  subject: string;
  html: string;
  attachments?: SendEmailParams['attachments'];
}) => Promise<{ ok: boolean; error?: string }>;

export type DeliveryOutcome = {
  recipients: number;
  sent: string[];
  failed: string[];
  alreadySent: number;
  skipped: boolean;
};

/** Sentinel recipient used to record a run that had no enabled recipients. */
export const NO_RECIPIENT = '__none__';

function preferenceFor(type: ReportType): 'notify_weekly_report' | 'notify_monthly_report' {
  return type === 'weekly' ? 'notify_weekly_report' : 'notify_monthly_report';
}

/** Active admins with the matching preference, de-duplicated case-insensitively. */
export function resolveReportRecipients(admins: AdminReportRecipientRow[], type: ReportType): string[] {
  const preference = preferenceFor(type);
  const seen = new Set<string>();
  const recipients: string[] = [];

  for (const admin of admins) {
    if (!admin.is_active) continue;
    if (!admin[preference]) continue;
    const email = (admin.email ?? '').trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    recipients.push(email);
  }

  return recipients;
}

/**
 * Send a prepared report to each recipient exactly once per period. Recipients
 * with a successful delivery are skipped; failed recipients are retried.
 */
export async function deliverReport(params: {
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  recipients: string[];
  content: ReportContent;
  store: ReportDeliveryStore;
  send: SendReportEmail;
}): Promise<DeliveryOutcome> {
  const { type, periodStart, periodEnd, content, store, send } = params;

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const email of params.recipients) {
    const trimmed = (email ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(trimmed);
  }

  if (unique.length === 0) {
    await store.record({
      reportType: type,
      periodStart,
      periodEnd,
      recipientEmail: NO_RECIPIENT,
      status: 'skipped',
      error: null,
    });
    return { recipients: 0, sent: [], failed: [], alreadySent: 0, skipped: true };
  }

  const sentBefore = await store.listSuccessfulRecipients(type, periodStart);
  const sentKeys = new Set(Array.from(sentBefore).map((email) => email.toLowerCase()));
  const pending = unique.filter((email) => !sentKeys.has(email.toLowerCase()));
  const alreadySent = unique.length - pending.length;

  const sent: string[] = [];
  const failed: string[] = [];

  for (const email of pending) {
    let outcome: { ok: boolean; error?: string };
    try {
      outcome = await send({ to: email, ...content });
    } catch (error) {
      outcome = { ok: false, error: error instanceof Error ? error.message : 'Email delivery failed' };
    }

    if (outcome.ok) {
      sent.push(email);
      await store.record({
        reportType: type,
        periodStart,
        periodEnd,
        recipientEmail: email,
        status: 'sent',
        error: null,
      });
    } else {
      failed.push(email);
      await store.record({
        reportType: type,
        periodStart,
        periodEnd,
        recipientEmail: email,
        status: 'failed',
        error: outcome.error ?? 'Email delivery failed',
      });
    }
  }

  return { recipients: unique.length, sent, failed, alreadySent, skipped: false };
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function mapSchedule(row: any): ReportScheduleRow {
  const student = one(row.students);
  const trainingClass = student ? one(student.training_classes) : null;
  const instructor = trainingClass ? one(trainingClass.instructors) : null;
  const site = trainingClass ? one(trainingClass.training_sites) : null;

  const classInfo: ClassInfo | null = trainingClass
    ? {
        id: trainingClass.id,
        name: trainingClass.name,
        level: trainingClass.level ?? null,
        siteName: site?.name ?? null,
        instructorName: instructor
          ? `${instructor.first_name ?? ''} ${instructor.last_name ?? ''}`.trim()
          : null,
      }
    : null;

  return {
    date: row.date,
    status: row.status,
    start_time: row.start_time,
    end_time: row.end_time,
    shift_type: row.shift_type,
    student_id: row.student_id,
    student: student ? { training_class: classInfo } : null,
  };
}

function mapClass(row: any): ClassWindowRow {
  const site = one(row.training_sites);
  const instructor = one(row.instructors);

  return {
    id: row.id,
    name: row.name,
    level: row.level ?? null,
    siteName: site?.name ?? null,
    instructorName: instructor
      ? `${instructor.first_name ?? ''} ${instructor.last_name ?? ''}`.trim()
      : null,
    classStartDate: row.class_start_date,
    rideTimeEndDate: row.ride_time_end_date,
    status: row.status,
  };
}

function supabaseStore(supabase: any): ReportDeliveryStore {
  return {
    async listSuccessfulRecipients(reportType, periodStart) {
      const { data, error } = await supabase
        .from('report_deliveries')
        .select('recipient_email')
        .eq('report_type', reportType)
        .eq('period_start', periodStart)
        .eq('status', 'sent');

      if (error) throw error;
      return new Set((data ?? []).map((row: { recipient_email: string }) => row.recipient_email));
    },

    async record(entry) {
      const { error } = await supabase.from('report_deliveries').upsert(
        {
          report_type: entry.reportType,
          period_start: entry.periodStart,
          period_end: entry.periodEnd,
          recipient_email: entry.recipientEmail,
          status: entry.status,
          error: entry.error,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'report_type,period_start,recipient_email' },
      );

      if (error) throw error;
    },
  };
}

export type ReportRunResult = {
  type: ReportType;
  periodLabel: string;
  recipients: number;
  sent: string[];
  failed: string[];
  alreadySent: number;
  skipped: boolean;
};

async function loadReportData(
  supabase: any,
  period: ReportPeriod,
  type: ReportType,
): Promise<{
  schedules: ReportScheduleRow[];
  lookahead: ReportScheduleRow[];
  blocks: { date: string; reason: string | null }[];
  preceptors: PreceptorLike[];
  classes: ClassWindowRow[];
  admins: AdminReportRecipientRow[];
  rosterRows: { status: string }[];
  registryRows: { trainingSites: { status: string }[]; instructors: { status: string }[] };
  evaluationRows: { overall_rating: number; is_flagged: boolean }[];
}> {
  const scheduleSelect =
    'date, status, start_time, end_time, shift_type, student_id, students!inner(training_class_id, training_classes(id, name, level, class_start_date, ride_time_end_date, status, training_sites(name), instructors(first_name, last_name)))';

  const [schedulesRes, lookaheadRes, blocksRes, preceptorsRes, classesRes, adminsRes] = await Promise.all([
    supabase.from('schedules').select(scheduleSelect).gte('date', period.periodStart).lte('date', period.periodEnd),
    supabase.from('schedules').select(scheduleSelect).gte('date', period.lookaheadStart).lte('date', period.lookaheadEnd),
    supabase.from('schedule_blocks').select('date, reason').gte('date', period.lookaheadStart).lte('date', period.lookaheadEnd),
    supabase.from('preceptors').select('id, shift, is_active'),
    supabase
      .from('training_classes')
      .select('id, name, level, class_start_date, ride_time_end_date, status, training_sites(name), instructors(first_name, last_name)'),
    supabase.from('admin_accounts').select('email, is_active, notify_weekly_report, notify_monthly_report'),
  ]);

  for (const result of [schedulesRes, lookaheadRes, blocksRes, preceptorsRes, classesRes, adminsRes]) {
    if (result.error) throw result.error;
  }

  let rosterRows: { status: string }[] = [];
  let registryRows = {
    trainingSites: [] as { status: string }[],
    instructors: [] as { status: string }[],
  };
  let evaluationRows: { overall_rating: number; is_flagged: boolean }[] = [];

  if (type === 'monthly') {
    const [studentsRes, sitesRes, instructorsRes, evaluationsRes] = await Promise.all([
      supabase.from('students').select('status'),
      supabase.from('training_sites').select('status'),
      supabase.from('instructors').select('status'),
      supabase
        .from('evaluations')
        .select('overall_rating, is_flagged')
        .gte('created_at', easternDayStartUtc(period.periodStart))
        .lt('created_at', easternDayEndUtc(period.periodEnd)),
    ]);

    for (const result of [studentsRes, sitesRes, instructorsRes, evaluationsRes]) {
      if (result.error) throw result.error;
    }

    rosterRows = studentsRes.data ?? [];
    registryRows = {
      trainingSites: sitesRes.data ?? [],
      instructors: instructorsRes.data ?? [],
    };
    evaluationRows = evaluationsRes.data ?? [];
  }

  return {
    schedules: (schedulesRes.data ?? []).map(mapSchedule),
    lookahead: (lookaheadRes.data ?? []).map(mapSchedule),
    blocks: blocksRes.data ?? [],
    preceptors: preceptorsRes.data ?? [],
    classes: (classesRes.data ?? []).map(mapClass),
    admins: adminsRes.data ?? [],
    rosterRows,
    registryRows,
    evaluationRows,
  };
}

function buildReportContent(
  type: ReportType,
  period: ReportPeriod,
  todayKey: string,
  data: Awaited<ReturnType<typeof loadReportData>>,
): ReportContent {
  const periodLabel = formatPeriodLabel(period);
  const activity = summarizeActivity(data.schedules, period.periodStart, period.periodEnd);
  const classes = hoursByClass(data.schedules, period.periodStart, period.periodEnd);
  const classWindows = classWindowsReport(data.classes, {
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    todayKey,
  });
  const lookahead = lookaheadCoverage({
    lookaheadStart: period.lookaheadStart,
    lookaheadEnd: period.lookaheadEnd,
    schedules: data.lookahead,
    blocks: data.blocks,
    preceptors: data.preceptors,
    classes: data.classes.map((row) => ({ name: row.name, ride_time_end_date: row.rideTimeEndDate })),
  });

  const weekly = { periodLabel, activity, classes, classWindows, lookahead };
  const monthly = type === 'monthly' ? {
    ...weekly,
    roster: rosterSnapshot(data.rosterRows),
    registry: registrySnapshot({
      trainingSites: data.registryRows.trainingSites,
      instructors: data.registryRows.instructors,
      activeClasses: classWindows.active.length,
    }),
    evaluations: evaluationSummary(data.evaluationRows),
  } : null;
  const content = monthly ? buildMonthlyReportEmail(monthly) : buildWeeklyReportEmail(weekly);
  return {
    ...content,
    attachments: [{
      filename: `wfd-ems-${type}-report-${period.periodStart}.pdf`,
      content_type: 'application/pdf',
      content: buildReportPdf(type, monthly ?? weekly),
    }],
  };
}

/**
 * Generate and deliver the report due for an Eastern calendar date. Returns a
 * summary so the caller can record it in durable job history.
 */
export async function runScheduledReport(params: {
  type: ReportType;
  todayKey: string;
  supabase?: any;
  send?: SendReportEmail;
}): Promise<ReportRunResult> {
  const period = reportPeriodFor(params.type, params.todayKey);
  const supabase = params.supabase ?? (await import('@/lib/supabase/admin')).createAdminClient();
  const send =
    params.send ?? (await import('@/lib/email')).sendEmail;

  const data = await loadReportData(supabase, period, params.type);
  const recipients = resolveReportRecipients(data.admins, params.type);
  const content = buildReportContent(params.type, period, params.todayKey, data);
  const outcome = await deliverReport({
    type: params.type,
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    recipients,
    content,
    store: supabaseStore(supabase),
    send,
  });

  return {
    type: params.type,
    periodLabel: formatPeriodLabel(period),
    recipients: outcome.recipients,
    sent: outcome.sent,
    failed: outcome.failed,
    alreadySent: outcome.alreadySent,
    skipped: outcome.skipped,
  };
}
