import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { createAdminClient } from '@/lib/supabase/admin';
import { canAccessAdmin } from '@/lib/roles';
import { publicEnv } from '@/lib/env';
import { auditLog } from '@/lib/audit';
import { adminStudentClassChangeBody, uuidSchema } from '@/lib/validation';
import { deriveClassPlacement } from '@/lib/student-class-placement';

function parseCookies(request: NextRequest) {
  const cookieHeader = request.headers.get('cookie') || '';
  return {
    getAll: () =>
      cookieHeader
        .split(';')
        .filter(Boolean)
        .map((c) => {
          const [name, ...rest] = c.trim().split('=');
          return { name, value: rest.join('=') };
        })
        .filter((cookie) => cookie.name),
    setAll: () => {},
  };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: studentId } = await params;

  const authClient = createServerClient(
    publicEnv.SUPABASE_URL,
    publicEnv.SUPABASE_ANON_KEY,
    { cookies: parseCookies(request) }
  );

  const { data: { user } } = await authClient.auth.getUser();
  if (!user || !canAccessAdmin(user)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!uuidSchema.safeParse(studentId).success) {
    return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = adminStudentClassChangeBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }

  const trainingClassId = parsed.data.trainingClassId;
  const adminClient = createAdminClient() as any;

  const { data: student, error: studentError } = await adminClient
    .from('students')
    .select('id, status, training_class_id, training_site_id, instructor_id')
    .eq('id', studentId)
    .maybeSingle();

  if (studentError) {
    return NextResponse.json({ error: studentError.message }, { status: 500 });
  }
  if (!student) {
    return NextResponse.json({ error: 'Student not found.' }, { status: 404 });
  }

  if ((student.training_class_id ?? null) === trainingClassId) {
    return NextResponse.json({ success: true, changed: false });
  }

  let updatePayload: Record<string, any>;

  if (trainingClassId === null) {
    updatePayload = {
      training_class_id: null,
      training_site_id: null,
      instructor_id: null,
    };
  } else {
    const { data: trainingClass, error: classError } = await adminClient
      .from('training_classes')
      .select(
        'id, name, status, training_site_id, instructor_id, class_start_date, ride_time_end_date, training_sites(id, name, organization_name), instructors(id, first_name, last_name, email, mobile_phone, business_phone)'
      )
      .eq('id', trainingClassId)
      .maybeSingle();

    if (classError) {
      return NextResponse.json({ error: classError.message }, { status: 500 });
    }
    if (!trainingClass) {
      return NextResponse.json({ error: 'Selected training class was not found.' }, { status: 400 });
    }
    if (trainingClass.status !== 'active' && trainingClass.id !== student.training_class_id) {
      return NextResponse.json({ error: 'Selected training class is not active.' }, { status: 400 });
    }

    updatePayload = {
      training_class_id: trainingClass.id,
      ...deriveClassPlacement(trainingClass, student.status),
    };
  }

  const { data: updated, error: updateError } = await adminClient
    .from('students')
    .update(updatePayload)
    .eq('id', studentId)
    .select('id, training_class_id, training_site_id, instructor_id, school_name, instructor_name, instructor_contact, access_until')
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  const oldClassId = student.training_class_id ?? 'none';
  const newClassId = trainingClassId ?? 'none';
  await auditLog(
    `Student class changed: ${studentId} (${oldClassId} -> ${newClassId})`,
    user.email || user.id || 'unknown'
  );

  return NextResponse.json({ success: true, changed: true, placement: updated });
}
