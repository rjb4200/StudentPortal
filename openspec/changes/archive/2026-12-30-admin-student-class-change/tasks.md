# Tasks

## 1. Placement Helper and Validation

- [x] 1.1 Add a pure helper module that derives a student's placement from a training class (site id, instructor id, legacy school/instructor/contact text, certified `access_until` from the class end date) and counts active (`pending`/`approved`) schedules outside a class date window; verify unit tests cover contact fallback order, certified vs pending access, and out-of-window counting.
- [x] 1.2 Add a Zod validation schema for the class-change request body accepting a UUID or null `trainingClassId` and rejecting malformed input; verify schema tests pass in `npm run test`.

## 2. Admin Class-Change API

- [x] 2.1 Implement `PATCH /api/admin/students/[id]/class` with existing admin cookie auth, student/class lookup, acceptance of active classes or the student's current class, rejection of inactive/unknown classes, single-row placement update, null/legacy clearing behavior, and audit log entry with student, old class, new class, and admin identity; verify route tests pass in `npm run test`.
- [x] 2.2 Add route tests covering non-admin rejection, invalid/inactive class rejection, certified student `access_until` sync, pending student access unchanged, legacy field derivation, and audit log calls; verify all route tests fail appropriately for missing behavior and pass once implemented.

## 3. Student Edit Form

- [x] 3.1 Load training classes with site/instructor details and the edited student's active schedule dates when the Account Management edit form opens; verify the form has the data needed for the selector, preview, and schedule warning via observable UI and `npm run build`.
- [x] 3.2 Add the Training Class selector with active classes, the current class even if inactive/expired, and a "No class / legacy" option, plus a read-only placement preview showing site, instructor, class dates, and derived access end; verify the selector and preview render as expected and class dates are not editable.
- [x] 3.3 Add confirmation preview and save handling for class changes calling the new admin endpoint, including before/after field summary, certified access change display, cancellation leaving data unchanged, and refreshing the student list after save; verify behavior manually and with `npm run build`.
- [x] 3.4 Display the schedule-window warning when the selected class excludes the student's pending/approved schedules without blocking save or modifying rides; verify warning and non-warning cases through the form and helper tests.
- [x] 3.5 Add the `rejected` option to the student Status selector and show existing rejection metadata read-only when present; verify rejected students display and edit their status correctly in the form.

## 4. Integration Verification

- [x] 4.1 Run `npm run test` and `npm run build` and verify both pass with all new tests included.
- [x] 4.2 Perform an end-to-end admin check: change a pending student's class and confirm synced placement, change a certified student's class and confirm `access_until` updates, confirm an out-of-window ride warning appears when applicable, and confirm a non-admin request receives 403.

## Workflow follow-up

- Archive the change after implementation and review; then sync the `admin-account-management` spec delta.
- Verify archived specs include the updated student account editing requirement and new class-change requirements.
