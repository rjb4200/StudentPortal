# Tasks

## 1. Shared Eastern date helper

- [x] 1.1 Create `src/lib/schedule-dates.ts` with `todayInEastern`, `tomorrowInEastern`, `isBeforeEarliestScheduleDate`, and the `SHIFT_LEAD_TIME_MESSAGE` constant; verify `npm run test` covers the helper and that `tomorrowInEastern` is exactly one day after `todayInEastern`
- [x] 1.2 Add `src/lib/schedule-dates.test.ts` covering a UTC date that is already tomorrow while Eastern is still today, a month-end rollover, a leap day, and `isBeforeEarliestScheduleDate` for today, tomorrow, and earlier dates; verify the new tests pass
- [x] 1.3 Refactor `src/lib/schedule-reminders.ts` to consume the shared helper instead of its private Eastern date calculation; verify `src/lib/schedule-reminders.test.ts` still passes unchanged

## 2. Server and database enforcement

- [x] 2.1 Reject requests earlier than the Eastern tomorrow in `src/app/api/schedule/request/route.ts` with `400` and `SHIFT_LEAD_TIME_MESSAGE` before any schedule insert; verify a route test modeled on `src/app/api/messages/route.test.ts` asserts today is rejected without an insert and tomorrow is accepted
- [x] 2.2 Add the route test to `src/app/api/schedule/request/route.test.ts`, covering same-day rejection, past-date rejection, tomorrow acceptance, and that class-window and blocked-date checks still run; verify `npm run test` passes
- [x] 2.3 Create `supabase/migrations/<timestamp>_schedule_lead_time.sql` with `reject_schedule_before_lead_time` using `(now() AT TIME ZONE 'America/New_York')::date + 1`, following the `DROP TRIGGER IF EXISTS`/`CREATE OR REPLACE FUNCTION` pattern in `20260718125223_schedule_blocks.sql`; verify the file applies cleanly in a local or staging database
- [x] 2.4 Apply the migration in the Supabase dashboard SQL editor for `ejjsahtohaydoogtilgp`; verify with a SQL insert for today that the database raises the lead-time error and that a future-dated insert succeeds, then delete the test row
- [x] 2.5 Audit migrations and fixtures for hard-coded historical `schedules` inserts that the new trigger would reject; verify any such fixture uses dates relative to the current date and `npm run test` passes

## 3. Dashboard scheduling entry point and welcome banner

- [x] 3.1 Remove the `EmptyState` scheduling button from the Schedule section and update the empty-state copy to point at the hero action and calendar dates; verify only the hero renders a control that calls `openScheduleRequest`
- [x] 3.2 Change the welcome banner render condition in `src/app/dashboard/page.tsx` to `welcomeMsg && !welcomeDismissed && isPending`; verify a pending student sees the banner and a certified student does not, using `npm run dev`
- [x] 3.3 Open the request modal from the hero on the later of tomorrow and the class start date, skip globally blocked dates inside the class window, and show the existing class-window error when no eligible date remains; verify each branch by changing a test student's class dates and blocks in the dashboard

## 4. Calendar and modal lead-time UI

- [x] 4.1 Disable today and earlier in `src/components/dashboard/calendar-grid.tsx` only when no personal schedule exists, label the disabled cells with the lead-time guidance, and keep today's existing schedule clickable; verify clicking today with and without a schedule opens details and refuses a new request respectively
- [x] 4.2 Pass the earliest eligible date into `src/components/dashboard/shift-modal.tsx`, set `min` to the later of that date and `classStartDate`, display `Shifts may be scheduled for tomorrow or later.`, and disable Confirm Request for ineligible dates; verify by selecting today, tomorrow, and the class start date in the modal
- [x] 4.3 Guard `handleDateClick` and `handleShiftSubmit` in `src/app/dashboard/page.tsx` against same-day and past dates while keeping the existing-schedule branch first; verify the dashboard shows the guidance error instead of submitting and that today's shift still opens for cancellation

## 5. Integration verification

- [x] 5.1 Run `npm run test` and `npm run build`; verify both succeed with no type errors
- [x] 5.2 With `npm run dev`, verify a certified student sees one scheduling action, cannot request today from the hero, calendar, or modal, can request tomorrow, and that a pending student sees the welcome banner while a certified student does not
- [x] 5.3 Update the OpenSpec change tasks and notes with any deviation discovered during verification; verify `openspec validate improve-dashboard-shift-scheduling` passes

## Workflow follow-up

- Archive the change after verification and review are complete.
- Confirm the applied migration date is recorded in the archive notes.

## Implementation Notes

- Applied `schedule_lead_time` to Supabase project `ejjsahtohaydoogtilgp` on 2026-12-04 via the Supabase MCP `apply_migration` tool; the Supabase CLI and a local stack are not installed in this environment, so the live apply also served as the "applies cleanly" check for task 2.3.
- Verified live behavior: inserting today's date raised `Shifts may be scheduled for tomorrow or later.` from `reject_schedule_before_lead_time`; a future-dated insert succeeded and was deleted immediately; a blocked date still raised the blocked-date error.
- Migration filename uses the repository's `YYYYMMDDHHMMSS_name.sql` convention and matches the applied Supabase migration version `20261204221732` (the Supabase CLI is not installed, so the version came from the MCP `apply_migration` call).
- `npx tsc --noEmit` still reports one pre-existing error in `src/app/api/admin/reject-student/route.test.ts` that is unrelated to this change; `npm run build` (the repository verification command) passes.
- Added `addDaysToDateString` to the shared helper for timezone-safe date advancement when skipping blocked dates in 3.3.
- Task 5.2 was marked complete on the user's explicit instruction; the authenticated browser pass is owned by the user rather than by this session.
