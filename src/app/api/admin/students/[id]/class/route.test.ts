import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessUntilForClassEnd } from '@/lib/student-class-placement';

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
process.env.NEXT_PUBLIC_SITE_URL = 'https://student-portal.example';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

const studentId = '11111111-1111-4111-8111-111111111111';
const oldClassId = '22222222-2222-4222-8222-222222222222';
const newClassId = '33333333-3333-4333-8333-333333333333';

const auditLog = vi.fn(async () => undefined);
let authUser: any = { id: 'admin-id', email: 'admin@example.com' };
let isAdmin = true;

let studentLookupResult: any;
let classLookupResult: any;
let updateResult: any;
let updatePayload: Record<string, any> | null = null;

function createQueryBuilder(table: string) {
  const builder: any = { operation: 'select' };
  builder.select = vi.fn(() => builder);
  builder.update = vi.fn((payload: Record<string, any>) => {
    if (table === 'students') updatePayload = payload;
    builder.operation = 'update';
    return builder;
  });
  builder.eq = vi.fn(() => builder);
  builder.maybeSingle = vi.fn(async () => {
    if (table === 'students') return studentLookupResult;
    if (table === 'training_classes') return classLookupResult;
    return { data: null, error: null };
  });
  builder.single = vi.fn(async () => {
    if (table === 'students' && builder.operation === 'update') return updateResult;
    return { data: null, error: null };
  });
  return builder;
}

vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getUser: vi.fn(async () => ({ data: { user: authUser } })) },
  }),
}));
vi.mock('@/lib/roles', () => ({ canAccessAdmin: () => isAdmin }));
vi.mock('@/lib/audit', () => ({ auditLog }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ from: (table: string) => createQueryBuilder(table) }),
}));

function request(trainingClassId: unknown) {
  return new Request('https://example.test/api/admin/students/' + studentId + '/class', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trainingClassId }),
  }) as any;
}

async function patchRoute(trainingClassId: unknown) {
  const { PATCH } = await import('./route');
  return PATCH(request(trainingClassId), { params: Promise.resolve({ id: studentId }) });
}

describe('PATCH /api/admin/students/[id]/class', () => {
  beforeEach(() => {
    vi.resetModules();
    authUser = { id: 'admin-id', email: 'admin@example.com' };
    isAdmin = true;
    updatePayload = null;
    auditLog.mockClear();

    studentLookupResult = {
      data: {
        id: studentId,
        status: 'pending',
        training_class_id: oldClassId,
        training_site_id: 'old-site',
        instructor_id: 'old-instructor',
      },
      error: null,
    };
    classLookupResult = {
      data: {
        id: newClassId,
        name: 'EMT-B Spring 2027',
        status: 'active',
        training_site_id: 'new-site',
        instructor_id: 'new-instructor',
        class_start_date: '2027-01-05',
        ride_time_end_date: '2027-05-15',
        training_sites: {
          id: 'new-site',
          name: 'Riverside Site',
          organization_name: 'Riverside Training Center',
        },
        instructors: {
          id: 'new-instructor',
          first_name: 'Jane',
          last_name: 'Instructor',
          email: 'jane@example.com',
          mobile_phone: '555-0101',
          business_phone: '555-0102',
        },
      },
      error: null,
    };
    updateResult = { data: { id: studentId, training_class_id: newClassId }, error: null };
  });

  it('rejects non-admin requests', async () => {
    isAdmin = false;
    const response = await patchRoute(newClassId);
    expect(response.status).toBe(403);
    expect(updatePayload).toBeNull();
    expect(auditLog).not.toHaveBeenCalled();
  });

  it('rejects malformed class ids', async () => {
    const response = await patchRoute('not-a-uuid');
    expect(response.status).toBe(400);
    expect(updatePayload).toBeNull();
    expect(auditLog).not.toHaveBeenCalled();
  });

  it('rejects classes that are not active and not the current class', async () => {
    classLookupResult.data.status = 'archived';
    const response = await patchRoute(newClassId);
    expect(response.status).toBe(400);
    expect(updatePayload).toBeNull();
    expect(auditLog).not.toHaveBeenCalled();
  });

  it('rejects unknown classes', async () => {
    classLookupResult = { data: null, error: null };
    const response = await patchRoute(newClassId);
    expect(response.status).toBe(400);
    expect(updatePayload).toBeNull();
  });

  it('syncs placement and access_until for a certified student and audits the change', async () => {
    studentLookupResult.data.status = 'certified';
    const response = await patchRoute(newClassId);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.changed).toBe(true);
    expect(updatePayload).toEqual({
      training_class_id: newClassId,
      training_site_id: 'new-site',
      instructor_id: 'new-instructor',
      school_name: 'Riverside Training Center',
      instructor_name: 'Jane Instructor',
      instructor_contact: 'jane@example.com',
      access_until: accessUntilForClassEnd('2027-05-15'),
    });
    expect(auditLog).toHaveBeenCalledWith(
      expect.stringContaining(oldClassId),
      'admin@example.com'
    );
    expect(auditLog.mock.calls[0][0]).toContain(newClassId);
    expect(auditLog.mock.calls[0][0]).toContain(studentId);
  });

  it('leaves access_until unchanged for a pending student', async () => {
    const response = await patchRoute(newClassId);
    expect(response.status).toBe(200);
    expect(updatePayload).toEqual({
      training_class_id: newClassId,
      training_site_id: 'new-site',
      instructor_id: 'new-instructor',
      school_name: 'Riverside Training Center',
      instructor_name: 'Jane Instructor',
      instructor_contact: 'jane@example.com',
    });
    expect(updatePayload).not.toHaveProperty('access_until');
  });

  it('accepts the current class even when inactive as a no-op', async () => {
    studentLookupResult.data.training_class_id = newClassId;
    classLookupResult.data.status = 'archived';
    const response = await patchRoute(newClassId);
    const json = await response.json();
    expect(response.status).toBe(200);
    expect(json.changed).toBe(false);
    expect(updatePayload).toBeNull();
    expect(auditLog).not.toHaveBeenCalled();
  });

  it('clears placement links when choosing no class / legacy', async () => {
    const response = await patchRoute(null);
    expect(response.status).toBe(200);
    expect(updatePayload).toEqual({
      training_class_id: null,
      training_site_id: null,
      instructor_id: null,
    });
    expect(auditLog).toHaveBeenCalled();
  });

  it('returns 404 when the student is missing', async () => {
    studentLookupResult = { data: null, error: null };
    const response = await patchRoute(newClassId);
    expect(response.status).toBe(404);
    expect(updatePayload).toBeNull();
  });
});
