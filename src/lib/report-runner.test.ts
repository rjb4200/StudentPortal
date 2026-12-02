import { describe, expect, it, vi } from 'vitest';
import {
  NO_RECIPIENT,
  deliverReport,
  resolveReportRecipients,
  runScheduledReport,
  type AdminReportRecipientRow,
  type ReportDeliveryStore,
} from '@/lib/report-runner';

function admin(overrides: Partial<AdminReportRecipientRow> & Pick<AdminReportRecipientRow, 'email'>): AdminReportRecipientRow {
  return {
    is_active: true,
    notify_weekly_report: true,
    notify_monthly_report: false,
    ...overrides,
  };
}

function createStore(existing: string[] = []) {
  const records: Parameters<ReportDeliveryStore['record']>[0][] = [];
  const store: ReportDeliveryStore = {
    async listSuccessfulRecipients() {
      return new Set(existing);
    },
    async record(entry) {
      records.push(entry);
    },
  };
  return { store, records };
}

describe('resolveReportRecipients', () => {
  it('keeps only active admins with the matching weekly preference', () => {
    expect(
      resolveReportRecipients(
        [
          admin({ email: 'a@example.com' }),
          admin({ email: 'b@example.com', is_active: false }),
          admin({ email: 'c@example.com', notify_weekly_report: false }),
          admin({ email: 'd@example.com', notify_weekly_report: false, notify_monthly_report: true }),
        ],
        'weekly',
      ),
    ).toEqual(['a@example.com']);
  });

  it('uses the monthly preference for monthly reports', () => {
    expect(
      resolveReportRecipients(
        [
          admin({ email: 'a@example.com' }),
          admin({ email: 'd@example.com', notify_weekly_report: false, notify_monthly_report: true }),
        ],
        'monthly',
      ),
    ).toEqual(['d@example.com']);
  });

  it('de-duplicates emails case-insensitively and drops blanks', () => {
    expect(
      resolveReportRecipients(
        [
          admin({ email: 'A@Example.com' }),
          admin({ email: 'a@example.com' }),
          admin({ email: '   ' }),
        ],
        'weekly',
      ),
    ).toEqual(['A@Example.com']);
  });
});

describe('deliverReport', () => {
  const content = { subject: 'Weekly Report', html: '<p>report</p>' };
  const base = { type: 'weekly' as const, periodStart: '2026-11-23', periodEnd: '2026-11-29', content };

  it('sends one email per recipient and records each success', async () => {
    const { store, records } = createStore();
    const send = vi.fn(async () => ({ ok: true }));

    const outcome = await deliverReport({ ...base, recipients: ['a@example.com', 'b@example.com'], store, send });

    expect(send).toHaveBeenCalledTimes(2);
    expect(outcome).toMatchObject({ recipients: 2, sent: ['a@example.com', 'b@example.com'], failed: [], skipped: false });
    expect(records.map((entry) => [entry.recipientEmail, entry.status])).toEqual([
      ['a@example.com', 'sent'],
      ['b@example.com', 'sent'],
    ]);
  });

  it('does not re-send to a recipient already marked sent', async () => {
    const { store } = createStore(['a@example.com']);
    const send = vi.fn(async () => ({ ok: true }));

    const outcome = await deliverReport({ ...base, recipients: ['a@example.com', 'b@example.com'], store, send });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'b@example.com' }));
    expect(outcome).toMatchObject({ sent: ['b@example.com'], alreadySent: 1 });
  });

  it('retries only failed recipients after a partial delivery', async () => {
    const { store, records } = createStore(['a@example.com']);
    const send = vi.fn(async () => ({ ok: true }));

    await deliverReport({ ...base, recipients: ['a@example.com', 'b@example.com'], store, send });

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ recipientEmail: 'b@example.com', status: 'sent' });
  });

  it('records a failure with its error and continues', async () => {
    const { store, records } = createStore();
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'Resend returned 500' })
      .mockResolvedValueOnce({ ok: true });

    const outcome = await deliverReport({ ...base, recipients: ['a@example.com', 'b@example.com'], store, send });

    expect(outcome).toMatchObject({ failed: ['a@example.com'], sent: ['b@example.com'] });
    expect(records[0]).toMatchObject({ recipientEmail: 'a@example.com', status: 'failed', error: 'Resend returned 500' });
  });

  it('records a thrown send error as a failure', async () => {
    const { store, records } = createStore();
    const send = vi.fn(async () => {
      throw new Error('network down');
    });

    await deliverReport({ ...base, recipients: ['a@example.com'], store, send });

    expect(records[0]).toMatchObject({ status: 'failed', error: 'network down' });
  });

  it('records a skipped run when no recipients are enabled', async () => {
    const { store, records } = createStore();
    const send = vi.fn(async () => ({ ok: true }));

    const outcome = await deliverReport({ ...base, recipients: [], store, send });

    expect(send).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ recipients: 0, skipped: true });
    expect(records[0]).toMatchObject({ recipientEmail: NO_RECIPIENT, status: 'skipped' });
  });

describe('runScheduledReport', () => {
  function createFakeSupabase(config: {
    admins: AdminReportRecipientRow[];
    schedules: any[];
  }) {
    const deliveries: any[] = [];

    function resolveData(table: string, state: { select: string; eq: Record<string, string> }) {
      if (table === 'schedules') return config.schedules;
      if (table === 'schedule_blocks') return [];
      if (table === 'preceptors') return [];
      if (table === 'admin_accounts') return config.admins;
      if (table === 'training_classes') {
        return state.select === 'status' ? [{ status: 'active' }] : [];
      }
      if (table === 'students') return [{ status: 'certified' }];
      if (table === 'training_sites') return [{ status: 'active' }];
      if (table === 'instructors') return [{ status: 'active' }];
      if (table === 'evaluations') return [];
      if (table === 'report_deliveries') {
        return deliveries.filter(
          (row) =>
            row.report_type === state.eq.report_type &&
            row.period_start === state.eq.period_start &&
            row.status === state.eq.status,
        );
      }
      return [];
    }

    return {
      deliveries,
      from(table: string) {
        const state = { select: '', eq: {} as Record<string, string> };
        const builder: any = {
          select(columns: string) {
            state.select = columns;
            return builder;
          },
          gte() {
            return builder;
          },
          lte() {
            return builder;
          },
          lt() {
            return builder;
          },
          eq(column: string, value: string) {
            state.eq[column] = value;
            return builder;
          },
          upsert(row: any) {
            const existing = deliveries.find(
              (entry) =>
                entry.report_type === row.report_type &&
                entry.period_start === row.period_start &&
                entry.recipient_email === row.recipient_email,
            );
            if (existing) Object.assign(existing, row);
            else deliveries.push(row);
            return Promise.resolve({ error: null });
          },
          then(resolve: (value: unknown) => unknown) {
            return resolve({ data: resolveData(table, state), error: null });
          },
        };
        return builder;
      },
    };
  }

  it.each([
    { type: 'weekly', todayKey: '2026-11-29', periodStart: '2026-11-23' },
    { type: 'monthly', todayKey: '2026-12-01', periodStart: '2026-11-01' },
  ] as const)('sends one $type report with a PDF and does not duplicate on a re-run', async ({ type, todayKey, periodStart }) => {
    const supabase = createFakeSupabase({
      admins: [
        admin({ email: 'admin@example.com', notify_monthly_report: true }),
        admin({ email: 'quiet@example.com', notify_weekly_report: false }),
        admin({ email: 'inactive@example.com', is_active: false }),
        admin({ email: 'ADMIN@example.com' }),
      ],
      schedules: [
        {
          date: '2026-11-25',
          status: 'approved',
          start_time: '7:00 AM',
          end_time: '1:00 PM',
          shift_type: 'custom',
          student_id: 's1',
          students: {
            training_class_id: 'class-1',
            training_classes: {
              id: 'class-1',
              name: 'EMT-B Fall 2026',
              level: 'B',
              training_sites: { name: 'Winchester Fire' },
              instructors: { first_name: 'Instructor', last_name: 'Smith' },
            },
          },
        },
      ],
    });
    const send = vi.fn<import('@/lib/report-runner').SendReportEmail>(async () => ({ ok: true }));

    const first = await runScheduledReport({ type, todayKey, supabase, send });

    expect(first.sent).toEqual(['admin@example.com']);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'admin@example.com' }));
    const attachments = send.mock.calls[0][0].attachments;
    expect(attachments).toHaveLength(1);
    expect(attachments?.[0]).toMatchObject({
      filename: `wfd-ems-${type}-report-${periodStart}.pdf`,
      content_type: 'application/pdf',
    });
    expect(Buffer.from(attachments![0].content, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    expect(supabase.deliveries).toHaveLength(1);
    expect(supabase.deliveries[0]).toMatchObject({
      report_type: type,
      period_start: periodStart,
      recipient_email: 'admin@example.com',
      status: 'sent',
    });

    const second = await runScheduledReport({ type, todayKey, supabase, send });

    expect(send).toHaveBeenCalledTimes(1);
    expect(second.alreadySent).toBe(1);
    expect(supabase.deliveries).toHaveLength(1);
  });
});

});
