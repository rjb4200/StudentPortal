# Design

## Context

See `proposal.md` for motivation. The Account Management page (`src/app/admin/accounts/page.tsx`) currently loads students and saves student edits directly from the browser via `supabase.from('students').update(...)`. Student placement fields (`training_class_id`, `training_site_id`, `instructor_id`) are written only by `register_onboarding_student` at onboarding, and `access_until` is written only by the approval route from the class's `ride_time_end_date`. The existing `students` relationship is read-only on the profile page. No schema changes are permitted for this change.

## Goals / Non-Goals

**Goals:**

- Let an admin change a student's training class from the existing Edit Student form without leaving the form.
- Keep linked site, instructor, legacy contact text, and certified access expiration consistent with the selected class.
- Make class-date ownership unambiguous: dates come from `training_classes` and are read-only in the student form.
- Surface schedule-window conflicts before save and record who changed what in the existing audit log.

**Non-Goals:**

- No student-level date override columns, no changes to `training_classes` from the student form, no changes to the schedule window trigger/MOU/reporting.
- No changes to onboarding registration or re-registration rules.
- No replacement of unrelated student edit fields or the existing browser-saved fields.

## Decisions

### Dedicated admin class-change endpoint

Add `PATCH /api/admin/students/[id]/class` with body `{ trainingClassId: uuid | null }`. It follows the existing admin route pattern used by `/api/admin/students/[id]/notes` and `/api/admin/reject-student`: authenticate the caller with the cookie-backed Supabase client, require `canAccessAdmin(user)`, then use the service-role client for reads/writes.

Rationale: class changes need server-side validation, derived fields, and audit logging. Keeping the existing form's direct browser update for other fields avoids a broad rewrite while putting the sensitive class operation behind an admin-checked endpoint.

The endpoint:

1. Validates the student id and `trainingClassId` (`uuid` or `null`).
2. Loads the student and the student's active schedule dates needed for context if desired.
3. Loads the selected class with its training site and instructor; rejects a missing class, or a class that is neither active nor the student's current class.
4. Computes the placement update and writes it in one `students` row update.
5. Writes an audit log entry containing the student, old class, new class, and admin email via the existing audit helper.
6. Returns the updated placement summary so the client can refresh.

### Shared placement derivation helper

Create a small pure helper (for example in `src/lib/`) that derives:

- `training_site_id` from the class,
- `instructor_id` from the class,
- `school_name` from the class site's `organization_name` (falling back to site name),
- `instructor_name` from instructor first/last name,
- `instructor_contact` from instructor email, then mobile phone, then business phone,
- `access_until` for certified students from `ride_time_end_date` at 23:59:59.999, matching the approval route's existing date construction.

Both the form preview and the server endpoint use the same helper, with the server recomputing from database rows and never trusting client-supplied placement values. The helper mirrors the fallback order used by `register_onboarding_student` where applicable.

### Class selection and read-only preview

When the edit form opens, load the list of training classes with site and instructor. Options include active classes plus the student's current class even if inactive/expired, and a `No class / legacy` option. Each option shows site, class name, date window, and lifecycle computed from today's date.

Selecting a class shows a read-only placement panel (site, instructor, start date, ride-time end date, derived access end). There are no per-student date inputs. If the class itself needs different dates, the admin uses Registry Management, which already edits shared class records.

Selecting `No class / legacy` (or leaving a legacy student without a class) does not require a class record; saving it clears `training_class_id`, `training_site_id`, and `instructor_id` while leaving the existing free-text legacy fields editable.

### Confirmation preview and save flow

On Save, if the selected `trainingClassId` differs from the student's current class, the form shows a confirmation dialog summarizing:

- old class -> new class,
- each placement field that will be updated (old value -> new value),
- `access_until` change only when the student is certified,
- out-of-window schedule warning count if any.

Confirming calls the class-change endpoint. Cancelling leaves the student unchanged. If the class did not change, the existing save path for the other fields remains. After a successful class change, the page reloads accounts and closes/updates the form as appropriate.

### Schedule-window warning

When the edit form opens, fetch the student's active schedules (`pending` and `approved` statuses) from `schedules`. Compare each schedule's `date` against the selected class's `class_start_date` and `ride_time_end_date` (local date strings), and show a warning with the count of out-of-window schedules. Cancelled and rejected schedules are ignored. The warning is informational and does not block saving; no schedule rows are modified.

### Rejected status option

Add `<option value="rejected">Rejected</option>` to the student Status selector. When the student has rejection metadata (`rejection_reason`, `rejected_at`, `rejected_by`), display it read-only in the edit form. Changing status through the existing form save leaves the historical rejection fields intact.

### Tests

Add Vitest coverage for:

- validation schema for class-change request (uuid/null and invalid id),
- placement derivation and `access_until` calculation (certified vs pending, fallback phone/contact order),
- endpoint authorization (non-admin rejected), invalid/inactive class rejection, active or current class acceptance, derived update values, certified `access_until` sync, and audit call,
- schedule-warning calculation (out-of-window vs all in-window, ignoring cancelled/rejected).

Component-level form behavior should remain covered by existing patterns; route and helper tests are the primary automated checks for this change.

## Risks / Trade-offs

- **Stale UI after a class change**: browser state may hold the old class list or student row. Mitigation: reload accounts after save and derive all update values server-side.
- **Legacy/contact text overwritten**: the confirmation preview makes overwrites explicit; admins can still edit legacy free-text fields afterward for legacy students.
- **Existing rides outside the new class window**: saving is not blocked and rides are not altered, so an admin could leave invalid rides in place. Mitigation: visible warning requiring review; schedule requests will be gated by the new class window going forward, and existing rides can be cancelled/rescheduled through normal admin flows.
- **Inactive current class**: preserving the current class in the selector avoids accidental data loss on unrelated edits, but the server accepts it only when it is the student's current class, preventing new assignments to inactive classes.
- **`access_until` sync scope**: only certified students have access expiration updated. Pending students remain without `access_until` until approval; expired/archived/rejected students keep their existing status and are not auto-reactivated.

## Migration Plan

No database migration is required. Deploy the new endpoint, helper, and form changes together. Rollback is a code revert; the student row data remains compatible because no new columns exist. The main spec update applies when the change is archived.
