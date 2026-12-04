import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
process.env.NEXT_PUBLIC_SITE_URL = 'https://student-portal.example';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

const student = {
  id: '11111111-1111-4111-8111-111111111111',
  full_name: 'Student One',
  email: 'student@example.com',
  status: 'certified',
  is_blacklisted: false,
  training_classes: { class_start_date: '2026-07-01', ride_time_end_date: '2026-08-31' },
};

const h = vi.hoisted(() => ({
  insert: vi.fn(),
  maybeSingle: vi.fn(),
  sendEmail: vi.fn(async () => ({ ok: true })),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: 'student-user-id' } } })) },
  }),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from }),
}));

vi.mock('@/lib/email', () => ({ sendEmail: h.sendEmail }));

vi.mock('@/lib/email-templates', () => ({
  buildShiftRequestedAdminEmail: vi.fn(() => ({ subject: 'Shift requested', html: '<p>shift</p>' })),
}));

function from(table: string) {
  const builder: any = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    maybeSingle: h.maybeSingle,
    insert: h.insert.mockImplementation((payload: unknown) => {
      builder.payload = payload;
      return builder;
    }),
    single: vi.fn(async () => {
      if (table === 'students') return { data: student, error: null };
      if (table === 'schedules') {
        return { data: { id: 'schedule-1', status: 'pending', ...builder.payload }, error: null };
      }
      return { data: null, error: null };
    }),
    then: (resolve: (value: unknown) => unknown) => {
      if (table === 'admin_accounts') {
        return Promise.resolve({ data: [{ email: 'admin@example.com' }], error: null }).then(resolve);
      }
      return Promise.resolve({ data: null, error: null }).then(resolve);
    },
  };
  return builder;
}

async function callRoute(body: Record<string, unknown>) {
  const { POST } = await import('./route');
  return POST(new Request('https://example.test/api/schedule/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as any);
}

const fullShift = { shiftType: 'full', startTime: '7:00 AM', endTime: '10:00 PM' };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-07-17T18:00:00.000Z'));
  h.insert.mockClear();
  h.maybeSingle.mockReset();
  h.maybeSingle.mockResolvedValue({ data: null, error: null });
  h.sendEmail.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('POST /api/schedule/request', () => {
  it('rejects a request for today without inserting a schedule', async () => {
    const response = await callRoute({ date: '2026-07-17', ...fullShift });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Shifts may be scheduled for tomorrow or later.');
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('rejects a request for a past date without inserting a schedule', async () => {
    const response = await callRoute({ date: '2026-07-10', ...fullShift });

    expect(response.status).toBe(400);
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('accepts a request for tomorrow', async () => {
    const response = await callRoute({ date: '2026-07-18', ...fullShift });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(h.insert).toHaveBeenCalledWith(expect.objectContaining({
      student_id: student.id,
      date: '2026-07-18',
      status: 'pending',
    }));
  });

  it('still rejects dates outside the class window', async () => {
    const response = await callRoute({ date: '2026-09-01', ...fullShift });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('Schedule date is outside your class ride-time window.');
    expect(h.insert).not.toHaveBeenCalled();
  });

  it('still rejects globally blocked dates', async () => {
    h.maybeSingle.mockResolvedValueOnce({ data: { date: '2026-07-18' }, error: null });

    const response = await callRoute({ date: '2026-07-18', ...fullShift });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('This date is unavailable for scheduling.');
    expect(h.insert).not.toHaveBeenCalled();
  });
});
