'use client';

import { useEffect, useState, Suspense } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Alert, Badge, Button, ConfirmDialog, FormField, Input, LoadingState, Modal, SectionCard, Tabs } from '@/components/ui';
import { AdminNavigation } from '@/components/admin/admin-navigation';
import { canAccessAdmin } from '@/lib/roles';
import { countSchedulesOutsideClassWindow, deriveClassPlacement } from '@/lib/student-class-placement';

type Tab = 'admins' | 'preceptors' | 'students';
type Confirmation =
  | { action: 'disable'; type: 'admin' | 'preceptor'; id: string }
  | { action: 'delete'; type: 'admin' | 'preceptor'; row: any; finalWarning?: boolean }
  | { action: 'reset'; row: any }
  | { action: 'provision'; message: string; payload: any };

type PendingClassChange = {
  studentId: string;
  trainingClassId: string | null;
  summary: { label: string; from: string; to: string }[];
  scheduleWarningCount: number;
};

const STATIONS = ['Station 1 - Downtown HQ', 'Station 2 - West Side', 'Station 3 - Industrial'];

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function localDateString() {
  const now = new Date();
  const month = `${now.getMonth() + 1}`.padStart(2, '0');
  const day = `${now.getDate()}`.padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function classSite(cls: any) {
  return firstRelation(cls?.training_sites);
}

function classInstructor(cls: any) {
  return firstRelation(cls?.instructors);
}

function classSiteName(cls: any) {
  return classSite(cls)?.name ?? 'No site';
}

function classInstructorName(cls: any) {
  const instructor = classInstructor(cls);
  if (!instructor) return 'No instructor';
  return `${instructor.first_name ?? ''} ${instructor.last_name ?? ''}`.trim() || 'No instructor';
}

function classLifecycle(cls: any) {
  if (!cls?.class_start_date || !cls?.ride_time_end_date) return 'Unknown lifecycle';
  const today = localDateString();
  if (cls.ride_time_end_date < today) return 'Expired';
  if (cls.class_start_date > today) return 'Upcoming';
  return 'In progress';
}

function classOptionLabel(cls: any) {
  const levelSuffix = cls.level ? ` [${cls.level}]` : '';
  return `${classSiteName(cls)} - ${cls.name}${levelSuffix} (${cls.class_start_date} to ${cls.ride_time_end_date}) - ${classLifecycle(cls)}`;
}

function classDisplayName(cls: any) {
  return cls ? `${classSiteName(cls)} - ${cls.name}` : 'No class / legacy';
}

function formatAccessDate(value: string | null | undefined) {
  if (!value) return 'None';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString();
}

function AccountsPageInner() {
  const editId = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('edit') : null;
  const supabase = createClient();

  const [tab, setTab] = useState<Tab>('admins');
  const [loading, setLoading] = useState(true);
  const [adminAccounts, setAdminAccounts] = useState<any[]>([]);
  const [preceptors, setPreceptors] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [trainingClasses, setTrainingClasses] = useState<any[]>([]);
  const [editingSchedules, setEditingSchedules] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  const [editing, setEditing] = useState<any>(null);
  const [editType, setEditType] = useState<'admin' | 'preceptor' | 'student' | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [formPassword, setFormPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [pendingClassChange, setPendingClassChange] = useState<PendingClassChange | null>(null);

  useEffect(() => {
    const checkAccessAndLoad = async () => {
      const { data } = await supabase.auth.getUser();
      if (!canAccessAdmin(data?.user)) {
        window.location.href = '/login';
        return;
      }
      await loadAll();
    };

    checkAccessAndLoad();
  }, []);

  useEffect(() => {
    if (editId && !loading) {
      const found = [...adminAccounts, ...preceptors, ...students].find(a => a.id === editId);
      if (found && adminAccounts.find(a => a.id === editId)) startEdit(found, 'admin');
      else if (found && preceptors.find(a => a.id === editId)) startEdit(found, 'preceptor');
      else if (found) startEdit(found, 'student');
    }
  }, [editId, loading]);

  async function loadAll() {
    setLoading(true);
    const [{ data: admins }, { data: precs }, { data: studs }, { data: classes }] = await Promise.all([
      supabase.from('admin_accounts').select('*').order('full_name'),
      supabase.from('preceptors').select('*').order('full_name'),
      supabase.from('students').select('*').order('full_name'),
      supabase.from('training_classes')
        .select('id, name, level, status, training_site_id, instructor_id, class_start_date, ride_time_end_date, training_sites(id, name, organization_name), instructors(id, first_name, last_name, email, mobile_phone, business_phone)')
        .order('class_start_date', { ascending: false }),
    ]);
    setAdminAccounts(admins ?? []);
    setPreceptors(precs ?? []);
    setStudents(studs ?? []);
    setTrainingClasses(classes ?? []);
    setLoading(false);
  }

  async function startEdit(row: any, type: 'admin' | 'preceptor' | 'student') {
    setEditing(row);
    setEditType(type);
    setForm({ ...row, training_class_id: row.training_class_id ?? '', password: '' });
    setFormPassword('');
    setMessage(null);
    setPendingClassChange(null);
    setEditingSchedules([]);

    if (type === 'student') {
      const { data } = await supabase
        .from('schedules')
        .select('date, status')
        .eq('student_id', row.id)
        .in('status', ['pending', 'approved']);
      setEditingSchedules(data ?? []);
    }
  }

  function cancelEdit() {
    setEditing(null); setEditType(null); setForm({}); setMessage(null);
    setPendingClassChange(null); setEditingSchedules([]);
  }

  function startNew(type: 'admin' | 'preceptor') {
    if (type === 'admin') {
      setEditing(null); setEditType('admin');
      setForm({ full_name: '', email: '', rank: '', notify_onboarding_complete: true, notify_evaluation_flagged: true, notify_student_messages: true, notify_weekly_report: false, notify_monthly_report: false, notify_schedule_requested: true, notify_class_mou: false, is_active: true });
      setFormPassword('');
    } else {
      setEditing(null); setEditType('preceptor');
      setForm({ full_name: '', email: '', station_unit: STATIONS[0], shift: '', bio: '', image_url: '', specialty_tags: '', notify_evaluation: false, notify_schedule_approved: false, is_active: true });
      setFormPassword('');
    }
    setMessage(null);
  }

  async function submitProvision(payload: any, confirmed: boolean, successMessage: string) {
    const res = await fetch('/api/admin/provision-account', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(confirmed ? { ...payload, confirmRoleChange: true } : payload),
    });
    const json = await res.json().catch(() => ({}));

    if (json.code === 'confirmation_required') {
      setSaving(false);
      setConfirmation({ action: 'provision', message: json.error, payload });
      return;
    }

    if (!res.ok || json.error) {
      setMessage('Error: ' + (json.error || 'Unable to create account.'));
      setSaving(false);
      return;
    }

    setMessage(successMessage);
    setSaving(false);
    cancelEdit();
    await loadAll();
  }

  function studentEditPayload() {
    return {
      full_name: form.full_name, email: form.email, phone: form.phone || null,
      school_name: form.school_name, instructor_name: form.instructor_name,
      instructor_contact: form.instructor_contact, status: form.status,
      is_blacklisted: form.is_blacklisted,
      is_test_record: form.is_test_record,
      auth_user_id: form.auth_user_id || null,
      previous_student_id: form.previous_student_id || null,
      no_show_count: Number(form.no_show_count) || 0,
    };
  }

  async function confirmClassChange() {
    if (!pendingClassChange || !editing) return;
    const { studentId, trainingClassId } = pendingClassChange;
    setPendingClassChange(null);
    setSaving(true); setMessage(null);

    const { error } = await supabase.from('students').update(studentEditPayload()).eq('id', studentId);
    if (error) { setMessage('Error: ' + error.message); setSaving(false); return; }

    const res = await fetch(`/api/admin/students/${studentId}/class`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trainingClassId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) {
      setMessage('Error: ' + (json.error || 'Unable to change training class.'));
      setSaving(false); return;
    }

    setMessage('Student updated.');
    setSaving(false); cancelEdit(); await loadAll();
  }

  async function saveEdit() {
    setSaving(true); setMessage(null);

    if (editType === 'student') {
      const selectedClassId = (form.training_class_id ?? '') || null;
      const currentClassId = editing?.training_class_id ?? null;
      if (selectedClassId !== currentClassId) {
        const selectedClass = trainingClasses.find((cls) => cls.id === selectedClassId) ?? null;
        const currentClass = trainingClasses.find((cls) => cls.id === currentClassId) ?? null;
        const selectedPlacement = selectedClass
          ? deriveClassPlacement(selectedClass, form.status ?? editing?.status)
          : null;
        const summary: PendingClassChange['summary'] = [
          { label: 'Class', from: classDisplayName(currentClass), to: selectedClass ? classDisplayName(selectedClass) : 'No class / legacy' },
          { label: 'Training site', from: currentClass ? classSiteName(currentClass) : 'None', to: selectedClass ? classSiteName(selectedClass) : 'None' },
          { label: 'Instructor', from: currentClass ? classInstructorName(currentClass) : (editing?.instructor_id || 'None'), to: selectedClass ? classInstructorName(selectedClass) : 'None' },
          { label: 'School / Program', from: editing?.school_name || '—', to: selectedPlacement ? selectedPlacement.school_name : (form.school_name || '—') },
          { label: 'Instructor Name', from: editing?.instructor_name || '—', to: selectedPlacement ? selectedPlacement.instructor_name : (form.instructor_name || '—') },
          { label: 'Instructor Contact', from: editing?.instructor_contact || '—', to: selectedPlacement ? selectedPlacement.instructor_contact : (form.instructor_contact || '—') },
          { label: 'Access until', from: formatAccessDate(editing?.access_until), to: selectedPlacement?.access_until ? formatAccessDate(selectedPlacement.access_until) : (selectedClass ? 'Unchanged (not certified)' : 'Unchanged') },
        ];
        const scheduleWarningCount = selectedClass
          ? countSchedulesOutsideClassWindow(editingSchedules, selectedClass.class_start_date, selectedClass.ride_time_end_date)
          : 0;
        setPendingClassChange({ studentId: editing.id, trainingClassId: selectedClassId, summary, scheduleWarningCount });
        setSaving(false);
        return;
      }

      const { error } = await supabase.from('students').update(studentEditPayload()).eq('id', editing.id);
      if (error) { setMessage('Error: ' + error.message); setSaving(false); return; }
      setMessage('Student updated.');
      setSaving(false); cancelEdit(); await loadAll(); return;
    }

    if (editType === 'admin') {
      if (!form.full_name.trim() || !form.email.trim()) { setMessage('Name and email required.'); setSaving(false); return; }
      if (!form.rank?.trim()) { setMessage('Rank is required.'); setSaving(false); return; }

      if (!editing) {
        if (!formPassword) { setMessage('Password is required for new accounts.'); setSaving(false); return; }
        await submitProvision({
          accountType: 'admin',
          email: form.email.trim(), password: formPassword,
          fullName: form.full_name.trim(), rank: form.rank.trim(),
          isActive: form.is_active,
          notifyOnboardingComplete: form.notify_onboarding_complete,
          notifyEvaluationFlagged: form.notify_evaluation_flagged,
          notifyStudentMessages: form.notify_student_messages,
          notifyWeeklyReport: form.notify_weekly_report,
          notifyMonthlyReport: form.notify_monthly_report,
          notifyScheduleRequested: form.notify_schedule_requested,
          notifyClassMou: form.notify_class_mou,
        }, false, 'Admin account saved.');
        return;
      }

      if (formPassword) {
        await fetch('/api/admin/update-auth-user', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: editing.auth_user_id, password: formPassword }),
        });
      }

      const payload: any = {
        full_name: form.full_name.trim(), email: form.email.trim(), rank: form.rank.trim(), is_active: form.is_active,
        notify_onboarding_complete: form.notify_onboarding_complete,
        notify_evaluation_flagged: form.notify_evaluation_flagged,
        notify_student_messages: form.notify_student_messages,
        notify_weekly_report: form.notify_weekly_report,
        notify_monthly_report: form.notify_monthly_report,
        notify_schedule_requested: form.notify_schedule_requested,
        notify_class_mou: form.notify_class_mou,
        updated_at: new Date().toISOString(),
      };

      const result = await supabase.from('admin_accounts').update(payload).eq('id', editing.id);

      if (result.error) { setMessage('Error: ' + result.error.message); setSaving(false); return; }
      setMessage('Admin account saved.');
    }

    if (editType === 'preceptor') {
      if (!form.full_name.trim()) { setMessage('Name is required.'); setSaving(false); return; }
      const email = form.email.trim();
      if (email && !formPassword && !editing) { setMessage('A password is required when an email is provided.'); setSaving(false); return; }

      if (!editing) {
        await submitProvision({
          accountType: 'preceptor',
          ...(email ? { email, password: formPassword } : {}),
          fullName: form.full_name.trim(),
          stationUnit: form.station_unit || undefined,
          shift: form.shift || null,
          bio: form.bio || undefined,
          imageUrl: form.image_url || undefined,
          specialtyTags: form.specialty_tags ? form.specialty_tags.split(',').map((t: string) => t.trim()).filter(Boolean) : undefined,
          notifyEvaluation: form.notify_evaluation,
          notifyScheduleApproved: form.notify_schedule_approved,
          isActive: form.is_active,
        }, false, 'Preceptor account saved.');
        return;
      }

      if (formPassword && editing.auth_user_id) {
        await fetch('/api/admin/update-auth-user', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: editing.auth_user_id, password: formPassword }),
        });
      }

      const payload: any = {
        full_name: form.full_name.trim(), email: email || null, is_active: form.is_active,
        bio: form.bio || null, image_url: form.image_url || null,
        station_unit: form.station_unit || null,
        shift: form.shift || null,
        specialty_tags: form.specialty_tags ? form.specialty_tags.split(',').map((t: string) => t.trim()).filter(Boolean) : null,
        notify_evaluation: form.notify_evaluation,
        notify_schedule_approved: form.notify_schedule_approved,
        updated_at: new Date().toISOString(),
      };

      const result = await supabase.from('preceptors').update(payload).eq('id', editing.id);

      if (result.error) { setMessage('Error: ' + result.error.message); setSaving(false); return; }
      setMessage('Preceptor account saved.');
    }

    setSaving(false); cancelEdit(); await loadAll();
  }

  async function resetTestStudent(row: any) {
    if (!row.is_test_record) {
      setMessage('Only records marked as test records can be reset.');
      return;
    }

    setSaving(true); setMessage(null);
    const res = await fetch('/api/admin/reset-test-student', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: row.email }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMessage('Error: ' + (json.error || 'Unable to reset test student.'));
      setSaving(false);
      return;
    }

    setMessage(`Reset ${json.deleted} test student record(s).`);
    setSaving(false); cancelEdit(); await loadAll();
  }

  async function disableAccount(type: 'admin' | 'preceptor', id: string) {
    const table = type === 'admin' ? 'admin_accounts' : 'preceptors';
    await supabase.from(table).update({ is_active: false }).eq('id', id);
    await loadAll();
  }

  async function deleteAccount(type: 'admin' | 'preceptor', row: any) {
    setDeleting(row.id);
    setDeleteError(null);

    if (row.auth_user_id) {
      try {
        const res = await fetch('/api/admin/delete-auth-user', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: row.auth_user_id }),
        });
        const data = await res.json();
        if (!res.ok || data.error) {
          setDeleteError(data.error || `Auth deletion failed with status ${res.status}`);
          setDeleting(null);
          return;
        }
      } catch (e: any) {
        setDeleteError(e?.message || 'Network error during auth deletion.');
        setDeleting(null);
        return;
      }
    }

    const table = type === 'admin' ? 'admin_accounts' : 'preceptors';
    try {
      const { error } = await supabase.from(table).delete().eq('id', row.id);
      if (error) {
        setDeleteError(`Failed to delete ${type} record: ${error.message}`);
      } else {
        await loadAll();
      }
    } catch (e: any) {
      setDeleteError(e?.message || `Failed to delete ${type} record.`);
    }
    setDeleting(null);
  }

  async function confirmDestructiveAction() {
    if (!confirmation) return;
    if (confirmation.action === 'delete' && !confirmation.finalWarning) {
      setConfirmation({ ...confirmation, finalWarning: true });
      return;
    }

    if (confirmation.action === 'provision') {
      const { payload } = confirmation;
      setConfirmation(null);
      setSaving(true);
      await submitProvision(payload, true, payload.accountType === 'admin' ? 'Admin account saved.' : 'Preceptor account saved.');
      return;
    }

    if (confirmation.action === 'disable') await disableAccount(confirmation.type, confirmation.id);
    if (confirmation.action === 'delete') await deleteAccount(confirmation.type, confirmation.row);
    if (confirmation.action === 'reset') await resetTestStudent(confirmation.row);
    setConfirmation(null);
  }

  const filteredStudents = students.filter(s =>
    !studentSearch || s.full_name.toLowerCase().includes(studentSearch.toLowerCase()) || s.email.toLowerCase().includes(studentSearch.toLowerCase())
  );

  const selectedClassId = editType === 'student' ? ((form.training_class_id ?? '') || null) : null;
  const currentClassId = editType === 'student' ? (editing?.training_class_id ?? null) : null;
  const selectedClass = trainingClasses.find((cls) => cls.id === selectedClassId) ?? null;
  const currentClass = trainingClasses.find((cls) => cls.id === currentClassId) ?? null;
  const classChanged = editType === 'student' && Boolean(editing) && selectedClassId !== currentClassId;
  const selectedPlacement = selectedClass
    ? deriveClassPlacement(selectedClass, form.status ?? editing?.status)
    : null;
  const selectableClasses = (() => {
    const active = trainingClasses.filter((cls) => cls.status === 'active');
    if (currentClass && !active.some((cls) => cls.id === currentClass.id)) {
      return [currentClass, ...active];
    }
    return active;
  })();
  const selectedAccessPreview = selectedClass
    ? (selectedPlacement?.access_until ? formatAccessDate(selectedPlacement.access_until) : 'Unchanged (not certified)')
    : 'None';
  const scheduleWarningCount = classChanged && selectedClass
    ? countSchedulesOutsideClassWindow(editingSchedules, selectedClass.class_start_date, selectedClass.ride_time_end_date)
    : 0;
  const hasRejectionMetadata = editType === 'student' && editing && (
    editing.rejection_reason || editing.rejected_at || editing.rejected_by
  );

  if (loading) {
    return <LoadingState label="Loading accounts..." />;
  }

  return (
    <div className="space-y-6">
      <AdminNavigation />
      <h1 className="text-2xl font-bold text-wfd-charcoal">Account Management</h1>

      {editing || editType ? (
        <SectionCard className="p-6">
          <h3 className="text-lg font-bold text-wfd-charcoal mb-4">
            {editing ? `Edit ${editType === 'admin' ? 'Admin' : editType === 'preceptor' ? 'Preceptor' : 'Student'}: ${editing.full_name || editing.email}` : `Add ${editType === 'admin' ? 'Admin' : 'Preceptor'}`}
          </h3>
          {message && <Alert tone={message.startsWith('Error:') ? 'danger' : 'info'}>{message}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Full Name" value={form.full_name || ''} onChange={e => setForm({...form, full_name: e.target.value})} />
            <Input label={editType === 'preceptor' ? 'Email (optional — leave blank for no login)' : 'Email'} type="email" value={form.email || ''} onChange={e => setForm({...form, email: e.target.value})} />
            {(editType === 'admin' || editType === 'preceptor') && (
              <Input label={`Password${editing ? ' (leave blank to keep)' : editType === 'preceptor' ? ' (optional)' : ''}`} type="password" value={formPassword} onChange={e => setFormPassword(e.target.value)} />
            )}

            {editType === 'student' && (
              <>
                <div className="sm:col-span-2">
                  <FormField
                    label="Training Class"
                    hint="Class dates come from the class record. To change class-wide dates, edit the class in Registry."
                  >
                    <select
                      value={form.training_class_id ?? ''}
                      onChange={e => setForm({...form, training_class_id: e.target.value})}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
                    >
                      <option value="">No class / legacy</option>
                      {selectableClasses.map((cls) => (
                        <option key={cls.id} value={cls.id}>{classOptionLabel(cls)}</option>
                      ))}
                    </select>
                  </FormField>
                </div>
                {selectedClass ? (
                  <div className="sm:col-span-2 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">Training site</span>
                        <p className="font-semibold text-wfd-charcoal">{classSiteName(selectedClass)}</p>
                      </div>
                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">Instructor</span>
                        <p className="font-semibold text-wfd-charcoal">{classInstructorName(selectedClass)}</p>
                      </div>
                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">Class start</span>
                        <p className="font-semibold text-wfd-charcoal">{selectedClass.class_start_date}</p>
                      </div>
                      <div>
                        <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">Ride-time end</span>
                        <p className="font-semibold text-wfd-charcoal">{selectedClass.ride_time_end_date}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="block text-xs font-semibold uppercase tracking-wide text-gray-500">Access until</span>
                        <p className="font-semibold text-wfd-charcoal">{selectedAccessPreview}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-gray-500">Class dates are read-only here. Change them for the whole class in Registry Management.</p>
                  </div>
                ) : (
                  <p className="sm:col-span-2 text-sm text-gray-500">
                    No class selected. Legacy school and instructor fields remain editable below.
                  </p>
                )}
                {classChanged && scheduleWarningCount > 0 && (
                  <div className="sm:col-span-2">
                    <Alert tone="warning" title="Schedules outside new class window">
                      This student has {scheduleWarningCount} pending or approved schedule(s) outside {selectedClass?.class_start_date} to {selectedClass?.ride_time_end_date}. Saving will not change those schedules.
                    </Alert>
                  </div>
                )}
                <Input label="Phone" value={form.phone || ''} onChange={e => setForm({...form, phone: e.target.value})} />
                <Input label="School / Program" value={form.school_name || ''} onChange={e => setForm({...form, school_name: e.target.value})} />
                <Input label="Instructor Name" value={form.instructor_name || ''} onChange={e => setForm({...form, instructor_name: e.target.value})} />
                <Input label="Instructor Contact" value={form.instructor_contact || ''} onChange={e => setForm({...form, instructor_contact: e.target.value})} />
                <FormField label="Status">
                  <select value={form.status || 'pending'} onChange={e => setForm({...form, status: e.target.value})} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900">
                    <option value="pending">Pending</option>
                    <option value="certified">Certified</option>
                    <option value="expired">Expired</option>
                    <option value="archived">Archived</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </FormField>
                {hasRejectionMetadata && (
                  <div className="sm:col-span-2 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm">
                    <p className="font-semibold text-wfd-charcoal">Rejection details (read-only)</p>
                    {editing.rejection_reason && (
                      <p className="mt-1 text-gray-700"><span className="font-semibold text-gray-500">Reason:</span> {editing.rejection_reason}</p>
                    )}
                    {editing.rejected_at && (
                      <p className="mt-1 text-gray-700"><span className="font-semibold text-gray-500">Rejected at:</span> {new Date(editing.rejected_at).toLocaleString()}</p>
                    )}
                    {editing.rejected_by && (
                      <p className="mt-1 text-gray-700"><span className="font-semibold text-gray-500">Rejected by:</span> {editing.rejected_by}</p>
                    )}
                  </div>
                )}
                <Input label="Auth User ID" value={form.auth_user_id || ''} onChange={e => setForm({...form, auth_user_id: e.target.value})} />
                <Input label="Previous Student ID" value={form.previous_student_id || ''} onChange={e => setForm({...form, previous_student_id: e.target.value})} />
                <div className="flex items-end gap-6 pb-2">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_blacklisted || false} onChange={e => setForm({...form, is_blacklisted: e.target.checked})} className="h-4 w-4" /> Blacklisted</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_test_record || false} onChange={e => setForm({...form, is_test_record: e.target.checked})} className="h-4 w-4" /> Test record</label>
                  <Input label="No-Shows" type="number" value={form.no_show_count ?? 0} onChange={e => setForm({...form, no_show_count: Number(e.target.value)})} />
                </div>
              </>
            )}

            {editType === 'preceptor' && (
              <>
                <FormField label="Station">
                  <select value={form.station_unit || STATIONS[0]} onChange={e => setForm({...form, station_unit: e.target.value})} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900">
                    {STATIONS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </FormField>
                <FormField label="Shift">
                  <select value={form.shift || ''} onChange={e => setForm({...form, shift: e.target.value})} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900">
                    <option value="">Unassigned</option>
                    <option value="first">First Shift</option>
                    <option value="second">Second Shift</option>
                    <option value="third">Third Shift</option>
                  </select>
                </FormField>
                <Input label="Image URL" value={form.image_url || ''} onChange={e => setForm({...form, image_url: e.target.value})} />
                <Input label="Specialty Tags (comma-separated)" value={form.specialty_tags || ''} onChange={e => setForm({...form, specialty_tags: e.target.value})} />
                <div className="col-span-2">
                  <FormField label="Bio">
                    <textarea value={form.bio || ''} onChange={e => setForm({...form, bio: e.target.value})} className="mt-1 min-h-20 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" />
                  </FormField>
                </div>
                <div className="flex items-end gap-4 pb-2 col-span-2">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_evaluation || false} onChange={e => setForm({...form, notify_evaluation: e.target.checked})} className="h-4 w-4" /> Evaluation alerts</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_schedule_approved || false} onChange={e => setForm({...form, notify_schedule_approved: e.target.checked})} className="h-4 w-4" /> Schedule alerts</label>
                </div>
              </>
            )}

            {(editType === 'admin' || editType === 'preceptor') && (
              <div className="flex items-end gap-4 pb-2 col-span-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active !== false} onChange={e => setForm({...form, is_active: e.target.checked})} className="h-4 w-4" /> Active</label>
              </div>
            )}

            {editType === 'admin' && (
              <div className="flex items-end gap-4 pb-2 col-span-2">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_onboarding_complete || false} onChange={e => setForm({...form, notify_onboarding_complete: e.target.checked})} className="h-4 w-4" /> Onboarding alerts</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_evaluation_flagged || false} onChange={e => setForm({...form, notify_evaluation_flagged: e.target.checked})} className="h-4 w-4" /> Evaluation alerts</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_student_messages || false} onChange={e => setForm({...form, notify_student_messages: e.target.checked})} className="h-4 w-4" /> Student message emails</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_weekly_report || false} onChange={e => setForm({...form, notify_weekly_report: e.target.checked})} className="h-4 w-4" /> Weekly report</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_monthly_report || false} onChange={e => setForm({...form, notify_monthly_report: e.target.checked})} className="h-4 w-4" /> Monthly report</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_schedule_requested ?? true} onChange={e => setForm({...form, notify_schedule_requested: e.target.checked})} className="h-4 w-4" /> Shift request alerts</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.notify_class_mou || false} onChange={e => setForm({...form, notify_class_mou: e.target.checked})} className="h-4 w-4" /> MOU alerts</label>
              </div>
            )}
            {(editType === 'admin' || editType === 'preceptor') && (
              <Input label={`Rank ${editType === 'admin' ? '(required)' : ''}`} value={form.rank || ''} onChange={e => setForm({...form, rank: e.target.value})} />
            )}
          </div>
          <div className="mt-4 flex gap-2">
            <Button onClick={saveEdit} loading={saving}>Save</Button>
            {editing && (editType === 'admin' || editType === 'preceptor') && <Button variant="danger" onClick={() => setConfirmation({ action: 'delete', type: editType, row: editing })}>Delete Account</Button>}
            {editing && editType === 'student' && editing.is_test_record && <Button variant="danger" onClick={() => setConfirmation({ action: 'reset', row: editing })}>Reset Test Student</Button>}
            <Button variant="secondary" onClick={cancelEdit}>Cancel</Button>
          </div>
        </SectionCard>
      ) : (
        <>
          <Tabs tabs={[{ value: 'admins', label: 'Admins' }, { value: 'preceptors', label: 'Preceptors' }, { value: 'students', label: 'Students' }]} value={tab} onChange={value => setTab(value as Tab)} />

          {deleteError && (
            <Alert tone="danger">{deleteError}</Alert>
          )}

          {tab === 'admins' && (
            <SectionCard className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">{adminAccounts.length} admin account(s)</p>
                <Button size="sm" onClick={() => startNew('admin')}>Add Admin</Button>
              </div>
              {adminAccounts.map(a => (
                <div key={a.id} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{a.full_name}</p>
                    <p className="text-xs text-gray-500">{a.email}{a.rank ? ` — ${a.rank}` : ''} {!a.is_active && <span className="text-orange-600">(inactive)</span>}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => startEdit(a, 'admin')}>Edit</Button>
                    <Button size="sm" variant="secondary" onClick={() => setConfirmation({ action: 'disable', type: 'admin', id: a.id })}>Disable</Button>
                    <Button size="sm" variant="danger" onClick={() => setConfirmation({ action: 'delete', type: 'admin', row: a })}>Delete</Button>
                  </div>
                </div>
              ))}
            </SectionCard>
          )}

          {tab === 'preceptors' && (
            <SectionCard className="space-y-3 p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-500">{preceptors.length} preceptor(s)</p>
                <Button size="sm" onClick={() => startNew('preceptor')}>Add Preceptor</Button>
              </div>
              {preceptors.map(p => (
                <div key={p.id} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{p.full_name}</p>
                    <p className="text-xs text-gray-500">{p.email || 'No email'} — {p.station_unit || 'Unassigned'} — {p.shift ? `${p.shift[0].toUpperCase()}${p.shift.slice(1)} Shift` : 'No shift'}</p>
                  </div>
                  <div className="flex flex-wrap gap-1 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => startEdit(p, 'preceptor')}>Edit</Button>
                    <Button size="sm" variant="secondary" onClick={() => setConfirmation({ action: 'disable', type: 'preceptor', id: p.id })}>Disable</Button>
                    <Button size="sm" variant="danger" onClick={() => setConfirmation({ action: 'delete', type: 'preceptor', row: p })}>Delete</Button>
                  </div>
                </div>
              ))}
            </SectionCard>
          )}

          {tab === 'students' && (
            <SectionCard className="space-y-3 p-4">
              <Input placeholder="Search students..." value={studentSearch} onChange={e => setStudentSearch(e.target.value)} />
              {filteredStudents.map(s => (
                <div key={s.id} className="flex flex-col gap-3 rounded-lg border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{s.full_name}</p>
                    <p className="text-xs text-gray-500">{s.email} — {s.school_name} — <Badge variant={s.status === 'certified' ? 'green' : s.status === 'pending' ? 'gold' : 'gray'}>{s.status}</Badge>{s.is_test_record && <Badge variant="gold" className="ml-1">Test</Badge>}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => startEdit(s, 'student')}>Edit</Button>
                  </div>
                </div>
              ))}
              {filteredStudents.length === 0 && <p className="text-sm text-gray-500">No students found.</p>}
            </SectionCard>
          )}
        </>
      )}
      <Modal
        open={pendingClassChange !== null}
        onClose={() => { if (!saving) setPendingClassChange(null); }}
        title="Confirm class change"
      >
        {pendingClassChange && (
          <div className="space-y-4 text-sm">
            <p className="text-gray-600">This will update the student&apos;s class and placement information:</p>
            <div className="space-y-2">
              {pendingClassChange.summary.map((item) => (
                <div key={item.label} className="rounded-lg border border-gray-200 p-3">
                  <p className="font-semibold text-wfd-charcoal">{item.label}</p>
                  <p className="mt-0.5 break-words text-gray-600">
                    <span className="text-gray-400 line-through">{item.from}</span>
                    <span className="mx-1 text-gray-400" aria-hidden="true">-&gt;</span>
                    <span className="font-medium text-wfd-charcoal">{item.to}</span>
                  </p>
                </div>
              ))}
            </div>
            {pendingClassChange.scheduleWarningCount > 0 && (
              <Alert tone="warning" title="Schedules outside new class window">
                {pendingClassChange.scheduleWarningCount} pending or approved schedule(s) fall outside the new class window. They will not be changed.
              </Alert>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setPendingClassChange(null)} disabled={saving}>Cancel</Button>
              <Button onClick={confirmClassChange} loading={saving}>Confirm class change</Button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmation !== null}
        title={confirmation?.action === 'delete' ? (confirmation.finalWarning ? 'Final deletion warning' : 'Delete account') : confirmation?.action === 'disable' ? 'Disable account' : confirmation?.action === 'provision' ? 'Confirm account change' : 'Reset test student'}
        description={confirmation?.action === 'delete' ? (confirmation.finalWarning ? 'This cannot be undone. Proceed with permanent deletion?' : `Delete ${confirmation.row.full_name} (${confirmation.row.email}) permanently?`) : confirmation?.action === 'disable' ? 'Disable this account?' : confirmation?.action === 'provision' ? confirmation.message : `Reset all test student records for ${confirmation?.row.email}? This deletes test-only student data and linked auth users.`}
        confirmLabel={confirmation?.action === 'delete' ? 'Delete account' : confirmation?.action === 'disable' ? 'Disable account' : confirmation?.action === 'provision' ? 'Confirm' : 'Reset test student'}
        onConfirm={confirmDestructiveAction}
        onClose={() => setConfirmation(null)}
        loading={saving || deleting !== null}
      />
    </div>
  );
}

export default function AccountsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading accounts..." />}>
      <AccountsPageInner />
    </Suspense>
  );
}
