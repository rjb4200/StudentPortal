# Design

See `proposal.md` for motivation and `specs/` for required behavior.

## Context

- `src/app/dashboard/page.tsx` derives `today` from `new Date().toISOString().split('T')[0]` (UTC), while `calendar-grid.tsx` uses date-fns in the browser's local zone. Neither compares against an Eastern calendar date.
- `openScheduleRequest` intentionally opens on today; `handleDateClick` rejects only dates before today; `ShiftModal` sets `min` to `classStartDate` only; `/api/schedule/request` validates shape and the class window but has no lead-time rule.
- The dashboard renders a hero action and, when no shifts exist, an `EmptyState` action that both call `openScheduleRequest`.
- The welcome banner renders when `welcomeMsg && !welcomeDismissed && !isPending`, which is the inverse of the intended audience. Redirects mean pending students do reach the dashboard.
- `public.schedules` has a student insert RLS policy and a `BEFORE INSERT` trigger that rejects globally blocked dates (`20260718125223_schedule_blocks.sql`). The request route writes with the service-role client, so RLS alone cannot enforce lead time for that path.
- `src/lib/schedule-reminders.ts` already computes Eastern "tomorrow" via `Intl.DateTimeFormat` with `America/New_York`, with unit tests.
- No code path inserts new schedules except the student request route; admin flows update existing rows.

## Goals / Non-Goals

**Goals:**
- One authoritative definition of "today" and "earliest requestable date" shared by the dashboard, calendar, modal, API, and tests.
- Reject same-day and past new requests at every layer that can create a schedule.
- Keep today's existing shifts fully usable.

**Non-Goals:**
- Changing how admins approve, reject, or cancel existing shifts.
- Reworking the shift time option rules or class-window rules.
- Adding admin tooling for same-day or backdated schedule creation.

## Decisions

### Shared Eastern date helper
Add `src/lib/schedule-dates.ts` exporting `todayInEastern`, `tomorrowInEastern`, `isBeforeEarliestScheduleDate(date, now)`, and the guidance constant `Shifts may be scheduled for tomorrow or later.` Implement with `Intl.DateTimeFormat(..., { timeZone: 'America/New_York' })`, the same technique already proven in `schedule-reminders.ts`; have that module consume the helper instead of duplicating the calculation.

**Why:** UTC-based `toISOString()` is wrong for Eastern evenings (20:00–23:59 ET is already the next UTC day), and local browser time is wrong for students travelling or with a misconfigured clock. One helper keeps UI and server aligned. **Alternative considered:** compare against `new Date()` local time everywhere — rejected because the server and browser can disagree and the database evaluates in its own session zone.

### Lead-time rule lives in the API and the database
The request route rejects `date < tomorrowInEastern()` after schema parsing with `400` and the guidance message. A new migration adds `reject_schedule_before_lead_time` (BEFORE INSERT, `DROP TRIGGER IF EXISTS` + `CREATE OR REPLACE FUNCTION`) evaluated as `(now() AT TIME ZONE 'America/New_York')::date + 1`.

**Why:** the route covers the real client and gives a readable error; the trigger covers direct student inserts allowed by RLS and any future service-role writer. This mirrors the existing blocked-date trigger, so there is one enforcement pattern to understand. **Alternative considered:** RLS `WITH CHECK` only — rejected because the API's service-role client bypasses RLS and the current message would be a generic policy violation.

### UI gating keys off personal schedules
The calendar disables today and earlier only when no personal schedule occupies the date; clicking today with a schedule continues to open `DayDetailModal`. `handleDateClick` keeps its existing-schedule branch before any date check.

**Why:** the requirement is about new requests, not about hiding an approved or pending shift that happens today.

### Single scheduling control in the hero
Remove the `EmptyState` action button and keep the hero action as the only new-request control. Update the empty-state copy to point at the hero action and calendar dates. Keep the "Schedule Another Shift" secondary action in the pending-requests and next-shift hero states because it is the same single control, not a second simultaneous one.

**Why:** the ambiguity comes from two visible buttons in the same view; removing the in-section duplicate satisfies "one primary scheduling action" while preserving the existing state-specific hero hierarchy.

### Welcome banner audience is the student status
Change the render condition to `welcomeMsg && !welcomeDismissed && isPending`. Leave the email-deliverability card untouched.

**Why:** the banner orients new students; certified students already receive operational status in the hero, summary cards, and email guidance.

## Risks / Trade-offs

- **Database trigger blocks all service-role inserts, including future admin backfill** → acceptable now because no admin insert path exists; if backfill is needed later, add an explicit admin-only exception in a dedicated change rather than weakening this rule.
- **Students whose class window ends today lose the ability to request** → show the existing "class ride-time window is not active" style error when no eligible date remains, instead of opening a modal with an invalid date.
- **Modal open across Eastern midnight** → recompute eligibility on submit and in the route; the client guard is convenience, the API and trigger are authoritative.
- **Two sources of truth for the message copy** → the API returns the same sentence the UI displays, centralized in the helper constant.
- **Seeding or test fixtures inserting historical schedules will now fail** → audit `supabase/migrations/` seeds and any fixtures; keep fixture dates relative to the current date rather than hard-coded past dates.

## Migration Plan

1. Author `supabase/migrations/<timestamp>_schedule_lead_time.sql` with the trigger and function.
2. Apply it in the Supabase dashboard SQL editor for project `ejjsahtohaydoogtilgp`, per repository rules.
3. No `database.types.ts` update is required because no table or column changes.
4. Rollback: drop the trigger and function; no data is rewritten.
