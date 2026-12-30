import { describe, expect, it } from 'vitest';
import {
  accessUntilForClassEnd,
  countSchedulesOutsideClassWindow,
  deriveClassPlacement,
} from '@/lib/student-class-placement';

const baseClass = {
  id: 'class-1',
  training_site_id: 'site-1',
  instructor_id: 'instructor-1',
  class_start_date: '2027-01-05',
  ride_time_end_date: '2027-05-15',
  training_sites: {
    name: 'Riverside Site',
    organization_name: 'Riverside Training Center',
  },
  instructors: {
    first_name: 'Jane',
    last_name: 'Instructor',
    email: 'jane@example.com',
    mobile_phone: '555-0101',
    business_phone: '555-0102',
  },
};

describe('deriveClassPlacement', () => {
  it('derives placement fields from the selected class', () => {
    expect(deriveClassPlacement(baseClass, 'certified')).toEqual({
      training_site_id: 'site-1',
      instructor_id: 'instructor-1',
      school_name: 'Riverside Training Center',
      instructor_name: 'Jane Instructor',
      instructor_contact: 'jane@example.com',
      access_until: accessUntilForClassEnd('2027-05-15'),
    });
  });

  it('falls back to site name and mobile or business phone contact', () => {
    const placement = deriveClassPlacement(
      {
        ...baseClass,
        training_sites: { name: 'Only Site Name', organization_name: '' },
        instructors: {
          ...baseClass.instructors,
          email: '',
          mobile_phone: '555-0101',
        },
      },
      'pending'
    );

    expect(placement.school_name).toBe('Only Site Name');
    expect(placement.instructor_contact).toBe('555-0101');
    expect(placement).not.toHaveProperty('access_until');

    const businessFallback = deriveClassPlacement(
      {
        ...baseClass,
        instructors: {
          ...baseClass.instructors,
          email: null,
          mobile_phone: null,
          business_phone: '555-0102',
        },
      },
      'pending'
    );
    expect(businessFallback.instructor_contact).toBe('555-0102');
  });

  it('updates access_until only for certified students', () => {
    expect(deriveClassPlacement(baseClass, 'certified').access_until).toBe(
      accessUntilForClassEnd('2027-05-15')
    );
    expect(deriveClassPlacement(baseClass, 'pending')).not.toHaveProperty('access_until');
    expect(deriveClassPlacement(baseClass, 'expired')).not.toHaveProperty('access_until');
    expect(deriveClassPlacement(baseClass, 'archived')).not.toHaveProperty('access_until');
    expect(deriveClassPlacement(baseClass, 'rejected')).not.toHaveProperty('access_until');
  });

  it('handles array relation values and missing relations', () => {
    const placement = deriveClassPlacement(
      {
        ...baseClass,
        training_sites: [baseClass.training_sites],
        instructors: [baseClass.instructors],
      },
      'pending'
    );
    expect(placement.school_name).toBe('Riverside Training Center');

    const missing = deriveClassPlacement(
      {
        ...baseClass,
        training_sites: null,
        instructors: null,
      },
      'pending'
    );
    expect(missing.school_name).toBe('');
    expect(missing.instructor_name).toBe('');
    expect(missing.instructor_contact).toBe('');
  });
});

describe('countSchedulesOutsideClassWindow', () => {
  const schedules = [
    { date: '2027-01-04', status: 'pending' },
    { date: '2027-01-05', status: 'approved' },
    { date: '2027-05-15', status: 'pending' },
    { date: '2027-05-16', status: 'approved' },
    { date: '2027-06-01', status: 'cancelled' },
    { date: '2027-06-01', status: 'rejected' },
  ];

  it('counts only active schedules outside the inclusive class window', () => {
    expect(countSchedulesOutsideClassWindow(schedules, '2027-01-05', '2027-05-15')).toBe(2);
  });

  it('returns zero when all active schedules are inside the window', () => {
    expect(
      countSchedulesOutsideClassWindow(
        [
          { date: '2027-01-05', status: 'approved' },
          { date: '2027-05-15', status: 'pending' },
        ],
        '2027-01-05',
        '2027-05-15'
      )
    ).toBe(0);
  });

  it('ignores cancelled/rejected schedules and returns zero without a class window', () => {
    expect(
      countSchedulesOutsideClassWindow(
        [
          { date: '2027-06-01', status: 'cancelled' },
          { date: '2027-06-01', status: 'rejected' },
          { date: '2027-03-01', status: 'pending' },
        ],
        '2027-01-05',
        '2027-05-15'
      )
    ).toBe(0);
    expect(countSchedulesOutsideClassWindow(schedules, null, '2027-05-15')).toBe(0);
    expect(countSchedulesOutsideClassWindow(null, '2027-01-05', '2027-05-15')).toBe(0);
  });
});
