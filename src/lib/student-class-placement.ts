export type PlacementSite = {
  name?: string | null;
  organization_name?: string | null;
};

export type PlacementInstructor = {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  mobile_phone?: string | null;
  business_phone?: string | null;
};

export type PlacementTrainingClass = {
  id?: string | null;
  training_site_id?: string | null;
  instructor_id?: string | null;
  class_start_date?: string | null;
  ride_time_end_date?: string | null;
  training_sites?: PlacementSite | PlacementSite[] | null;
  instructors?: PlacementInstructor | PlacementInstructor[] | null;
};

export type StudentPlacementUpdate = {
  training_site_id: string | null;
  instructor_id: string | null;
  school_name: string;
  instructor_name: string;
  instructor_contact: string;
  access_until?: string;
};

export type ScheduleWindowEntry = {
  date?: string | null;
  status?: string | null;
};

const ACTIVE_SCHEDULE_STATUSES = new Set(['pending', 'approved']);

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function trimmed(value: string | null | undefined): string {
  return value?.trim() ?? '';
}

export function accessUntilForClassEnd(rideTimeEndDate: string): string {
  return new Date(`${rideTimeEndDate}T23:59:59.999`).toISOString();
}

export function deriveClassPlacement(
  trainingClass: PlacementTrainingClass,
  studentStatus: string | null | undefined
): StudentPlacementUpdate {
  const site = one(trainingClass.training_sites);
  const instructor = one(trainingClass.instructors);

  const schoolName = trimmed(site?.organization_name) || trimmed(site?.name);
  const instructorName = [trimmed(instructor?.first_name), trimmed(instructor?.last_name)]
    .filter(Boolean)
    .join(' ');
  const instructorContact =
    trimmed(instructor?.email) ||
    trimmed(instructor?.mobile_phone) ||
    trimmed(instructor?.business_phone);

  const update: StudentPlacementUpdate = {
    training_site_id: trainingClass.training_site_id ?? null,
    instructor_id: trainingClass.instructor_id ?? null,
    school_name: schoolName,
    instructor_name: instructorName,
    instructor_contact: instructorContact,
  };

  if (studentStatus === 'certified' && trainingClass.ride_time_end_date) {
    update.access_until = accessUntilForClassEnd(trainingClass.ride_time_end_date);
  }

  return update;
}

export function countSchedulesOutsideClassWindow(
  schedules: readonly ScheduleWindowEntry[] | null | undefined,
  classStartDate: string | null | undefined,
  classEndDate: string | null | undefined
): number {
  if (!classStartDate || !classEndDate) return 0;

  return (schedules ?? []).filter((schedule) => {
    if (!schedule?.date || !schedule?.status) return false;
    if (!ACTIVE_SCHEDULE_STATUSES.has(schedule.status)) return false;
    return schedule.date < classStartDate || schedule.date > classEndDate;
  }).length;
}
