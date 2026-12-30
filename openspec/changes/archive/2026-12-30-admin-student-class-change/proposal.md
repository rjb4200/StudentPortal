# Proposal

## Why

Students occasionally select the wrong training class (term) during onboarding, and there is currently no supported admin path to correct it. Re-registration is blocked for pending or certified students, and manual database edits can leave the student's linked training site, instructor, legacy contact text, and access expiration out of sync with the new class. Admins need a safe way to move a student to the correct class from the existing student edit flow.

## What Changes

- Add a **Training Class** selector to the admin student Edit form in Account Management. It lists active training classes, always includes the student's currently assigned class even if inactive or expired, and offers a "No class / legacy" option.
- Show a read-only placement preview under the selector with the selected class's training site, instructor, class start date, and ride-time end date. Class dates remain owned by the class record and are not editable from the student form.
- When the class changes, offer to update the student's associated placement data together: `training_class_id`, `training_site_id`, `instructor_id`, legacy `school_name` / `instructor_name` / `instructor_contact`, and `access_until` for certified students (using the new class's ride-time end date). Show a before/after confirmation preview before saving.
- Warn the admin when the student already has requested or approved rides outside the new class date window, without automatically deleting or modifying those rides.
- Save class changes through an admin-checked server endpoint with request validation and an audit log entry recording the old and new class. The existing student edit form continues to edit its current fields.
- Add the missing `rejected` option to the student Status selector in the edit form, including read-only display of existing rejection metadata.

### Out of scope

- No database migration and no new student-level date override columns.
- No per-student class start or end date editing.
- No editing of shared `training_classes` dates from the student edit form; class-wide date changes remain in Registry Management.
- No changes to the schedule window trigger, class MOU, reporting, or onboarding registration behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `admin-account-management`: Student account editing gains training class reassignment, associated placement synchronization, schedule-window warnings, audit logging, and the missing `rejected` status option.

## Impact

- Admin Account Management page: `src/app/admin/accounts/page.tsx` student edit form and save flow.
- Admin student API: add or extend an admin-checked route under `src/app/api/admin/` for student placement/class update.
- Validation schemas: `src/lib/validation.ts` and tests.
- Audit logging via `src/lib/audit.ts`.
- Unit and route tests for validation, class-change sync behavior, warnings, and authorization.
- Existing `admin-account-management` spec delta.
- No database schema changes, migrations, or new dependencies.
