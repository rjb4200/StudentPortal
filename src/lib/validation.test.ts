import { describe, expect, it } from 'vitest';
import {
  adminRegistryUpsertBody,
  adminStudentClassChangeBody,
  classDateRangeSchema,
  deleteStudentBody,
  instructorRegistrationBody,
  maintenancePurgeBody,
  onboardingRegistrationWithClassBody,
  scheduleActionBody,
  scheduleBlockBody,
  scheduleBlockRangeBody,
  scheduleCreateBody,
  trainingClassDetailsSchema,
  trainingSiteDetailsSchema,
} from '@/lib/validation';

const uuid = '11111111-1111-4111-8111-111111111111';

describe('adminStudentClassChangeBody', () => {
  it('accepts a training class UUID or null', () => {
    expect(adminStudentClassChangeBody.safeParse({ trainingClassId: uuid }).success).toBe(true);
    expect(adminStudentClassChangeBody.safeParse({ trainingClassId: null }).success).toBe(true);
  });

  it('rejects missing or malformed training class ids', () => {
    expect(adminStudentClassChangeBody.safeParse({}).success).toBe(false);
    expect(adminStudentClassChangeBody.safeParse({ trainingClassId: 'bad-id' }).success).toBe(false);
  });
});

describe('classDateRangeSchema', () => {
  it('accepts inclusive class date ranges', () => {
    expect(classDateRangeSchema.safeParse({ classStartDate: '2026-07-01', rideTimeEndDate: '2026-07-01' }).success).toBe(true);
  });

  it('rejects ride-time end before class start', () => {
    expect(classDateRangeSchema.safeParse({ classStartDate: '2026-07-02', rideTimeEndDate: '2026-07-01' }).success).toBe(false);
  });
});

describe('onboardingRegistrationWithClassBody', () => {
  it('requires a valid training class id', () => {
    expect(onboardingRegistrationWithClassBody.safeParse({
      fullName: 'Student One',
      email: 'student@example.com',
      phone: '',
      schoolName: '',
      instructorName: '',
      instructorContact: '',
      trainingClassId: uuid,
    }).success).toBe(true);

    expect(onboardingRegistrationWithClassBody.safeParse({
      fullName: 'Student One',
      email: 'student@example.com',
      phone: '',
      schoolName: '',
      instructorName: '',
      instructorContact: '',
      trainingClassId: 'bad-id',
    }).success).toBe(false);
  });
});

describe('instructorRegistrationBody', () => {
  const valid = {
    instructor: {
      mode: 'new' as const,
      firstName: 'Jane',
      lastName: 'Instructor',
      email: 'jane@example.com',
      mobilePhone: '859-555-1212',
      businessPhone: '',
      credentials: 'Paramedic Instructor',
      title: 'Coordinator',
      preferredContactMethod: 'email',
      preferredContactHours: 'Weekdays',
      contactInstructions: '',
    },
    site: {
      mode: 'new' as const,
      name: 'Site A',
      organizationName: 'School A',
      address: '1 Main St',
      city: 'Winchester',
      state: 'KY',
      zipCode: '40391',
      mainPhone: '',
    },
    class: {
      name: 'Summer Cohort',
      classStartDate: '2026-07-01',
      rideTimeEndDate: '2026-08-01',
      notes: '',
    },
    mou: {
      mode: 'signed' as const,
      effectiveDate: '2026-06-15',
      trainingOrganizationName: 'School A',
      representativeName: 'Jane Instructor',
      representativeTitle: 'Coordinator',
      representativeSignature: 'Jane Instructor',
      mouBodySnapshot: 'This is the MOU body text for the test.',
    },
  };

  it('accepts valid instructor registrations', () => {
    expect(instructorRegistrationBody.safeParse(valid).success).toBe(true);
  });

  it.each(['existing_mou', 'will_execute_separately'] as const)('accepts a skipped MOU with reason %s', (reason) => {
    expect(instructorRegistrationBody.safeParse({
      ...valid,
      mou: { mode: 'skipped', reason, acknowledgedName: 'Jane Instructor' },
    }).success).toBe(true);
  });

  it('rejects missing or invalid skip acknowledgment details', () => {
    expect(instructorRegistrationBody.safeParse({ ...valid, mou: { mode: 'skipped', reason: 'other', acknowledgedName: 'Jane Instructor' } }).success).toBe(false);
    expect(instructorRegistrationBody.safeParse({ ...valid, mou: { mode: 'skipped', reason: 'existing_mou', acknowledgedName: '  ' } }).success).toBe(false);
    expect(instructorRegistrationBody.safeParse({ ...valid, mou: { mode: 'skipped', reason: 'existing_mou' } }).success).toBe(false);
    expect(instructorRegistrationBody.safeParse({ ...valid, mou: { mode: 'signed', representativeSignature: '' } }).success).toBe(false);
  });

  it('rejects invalid class windows', () => {
    expect(instructorRegistrationBody.safeParse({
      ...valid,
      class: { ...valid.class, rideTimeEndDate: '2026-06-30' },
    }).success).toBe(false);
  });
});

describe('trainingSiteDetailsSchema postal fields', () => {
  const valid = {
    name: 'Site A', organizationName: 'School A', address: '1 Main St', city: 'Owingsville', state: 'KY', zipCode: '40360', mainPhone: '',
  };

  it.each(['40360', '40360-1234'])('accepts ZIP format %s', (zipCode) => {
    expect(trainingSiteDetailsSchema.safeParse({ ...valid, zipCode }).success).toBe(true);
  });

  it('rejects invalid ZIP formats and state codes', () => {
    expect(trainingSiteDetailsSchema.safeParse({ ...valid, zipCode: '4036' }).success).toBe(false);
    expect(trainingSiteDetailsSchema.safeParse({ ...valid, state: 'Kentucky' }).success).toBe(false);
  });
});

describe('scheduleCreateBody', () => {
  it('validates schedule creation input', () => {
    expect(scheduleCreateBody.safeParse({ date: '2026-07-01', shiftType: 'full', startTime: '7:00 AM', endTime: '10:00 PM' }).success).toBe(true);
    expect(scheduleCreateBody.safeParse({ date: '07/01/2026', shiftType: 'full', startTime: '7:00 AM', endTime: '7:00 AM' }).success).toBe(false);
    expect(scheduleCreateBody.safeParse({ date: '2026-07-01', shiftType: 'custom', startTime: '9:00 PM', endTime: '10:00 PM' }).success).toBe(true);
    expect(scheduleCreateBody.safeParse({ date: '2026-07-01', shiftType: 'custom', startTime: '10:00 PM', endTime: '7:00 AM' }).success).toBe(false);
    expect(scheduleCreateBody.safeParse({ date: '2026-07-01', shiftType: 'custom', startTime: '10:00 PM', endTime: '11:00 PM' }).success).toBe(false);
  });
});

describe('adminRegistryUpsertBody', () => {
  it('validates training class upserts and date windows', () => {
    expect(adminRegistryUpsertBody.safeParse({
      table: 'training_classes',
      data: {
        trainingSiteId: uuid,
        instructorId: uuid,
        name: 'Class A',
        classStartDate: '2026-07-01',
        rideTimeEndDate: '2026-08-01',
        notes: '',
      },
    }).success).toBe(true);

    expect(adminRegistryUpsertBody.safeParse({
      table: 'training_classes',
      data: {
        trainingSiteId: uuid,
        instructorId: uuid,
        name: 'Class A',
        classStartDate: '2026-08-01',
        rideTimeEndDate: '2026-07-01',
        notes: '',
      },
    }).success).toBe(false);
  });
});

describe('trainingClassDetailsSchema', () => {
  it('rejects an end-of-ride-time date before the class begins', () => {
    const result = trainingClassDetailsSchema.safeParse({
      name: 'Summer Cohort',
      classStartDate: '2026-07-02',
      rideTimeEndDate: '2026-07-01',
      notes: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].path).toEqual(['rideTimeEndDate']);
    }
  });
});

describe('schedule block validation', () => {
  it('accepts a global block with an optional student-visible reason', () => {
    expect(scheduleBlockBody.safeParse({ date: '2026-07-21', reason: 'Station training day.' }).success).toBe(true);
    expect(scheduleBlockBody.safeParse({ date: '2026-07-21', reason: '' }).success).toBe(true);
    expect(scheduleBlockBody.safeParse({ date: '07/21/2026', reason: '' }).success).toBe(false);
  });

  it('accepts inclusive ranges up to 31 days and rejects invalid ranges', () => {
    expect(scheduleBlockRangeBody.safeParse({ startDate: '2026-07-01', endDate: '2026-07-31', reason: '' }).success).toBe(true);
    expect(scheduleBlockRangeBody.safeParse({ startDate: '2026-07-31', endDate: '2026-07-01', reason: '' }).success).toBe(false);
    expect(scheduleBlockRangeBody.safeParse({ startDate: '2026-07-01', endDate: '2026-08-01', reason: '' }).success).toBe(false);
  });

  it('accepts only supported combined schedule actions', () => {
    expect(scheduleActionBody.safeParse({ studentId: uuid, scheduleId: uuid, action: 'approved_and_blocked' }).success).toBe(true);
    expect(scheduleActionBody.safeParse({ scheduleId: uuid, action: 'rejected_and_blocked' }).success).toBe(true);
    expect(scheduleActionBody.safeParse({ scheduleId: uuid, action: 'blocked' }).success).toBe(false);
  });
});

describe('maintenance safety validation', () => {
  it('requires deliberate purge confirmation and reason', () => {
    expect(maintenancePurgeBody.safeParse({
      exportConfirmed: true,
      dryRunReviewed: true,
      confirmation: 'PURGE STUDENT DATA',
      reason: 'End of cohort cleanup after export.',
    }).success).toBe(true);

    expect(maintenancePurgeBody.safeParse({
      exportConfirmed: true,
      dryRunReviewed: true,
      confirmation: 'PURGE',
      reason: 'End of cohort cleanup after export.',
    }).success).toBe(false);

    expect(maintenancePurgeBody.safeParse({
      exportConfirmed: true,
      dryRunReviewed: true,
      confirmation: 'PURGE STUDENT DATA',
      reason: '',
    }).success).toBe(false);
  });

  it('accepts reason-aware abandoned registration deletion payloads', () => {
    expect(deleteStudentBody.safeParse({
      studentId: uuid,
      context: 'abandoned-registration',
      reason: 'Duplicate incomplete registration.',
    }).success).toBe(true);

    expect(deleteStudentBody.safeParse({
      studentId: uuid,
      context: 'unexpected-context',
      reason: 'Duplicate incomplete registration.',
    }).success).toBe(false);
  });
});
