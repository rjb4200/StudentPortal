# Proposal

## Why

Students can currently submit a shift request for today: the dashboard opens the request modal on today's date, the calendar accepts today's cell, the date picker only constrains dates to the class window, and the request API performs no lead-time check. The dashboard also presents two separate "Schedule a Shift" controls that start the same flow, which makes the scheduling entry point ambiguous. Separately, certified students still see the onboarding welcome banner even though it is only meant to orient new students, so the operational dashboard carries onboarding-style copy.

Fixes [#87](https://github.com/rjb4200/StudentPortal/issues/87).

## What Changes

- Remove the duplicate scheduling control so exactly one scheduling action starts the shift request flow; the hero command bar keeps the single "Schedule a Shift" action and calendar date selection remains available.
- Allow tomorrow or later for new shift requests across the dashboard, the calendar, the request modal, and the request API.
- Keep today's existing shifts reachable for viewing and cancellation; only new requests are blocked.
- Show the guidance "Shifts may be scheduled for tomorrow or later." wherever a student chooses a date for a new request.
- Add defense-in-depth enforcement so a schedule insertion dated before tomorrow is rejected even when it bypasses the dashboard.
- Show the onboarding welcome banner only to pending students; hide it for certified students while leaving the separate email-deliverability notice unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `scheduling-calendar`: new shift requests require tomorrow or later; past and same-day dates are not eligible; enforcement covers the API and database writer paths, not just the calendar UI.
- `shift-modal-date-picker`: the modal's `min` date becomes the later of tomorrow and the class start date, and the modal states the tomorrow-or-later rule.
- `student-dashboard`: exactly one scheduling entry point is presented for a new request, and today's existing shifts remain viewable and cancellable.
- `admin-configurable-messaging`: the welcome message is shown only to pending students and is hidden from certified students.

## Impact

- `src/app/dashboard/page.tsx` — single scheduling entry point, earliest-date defaults, click handling, welcome banner condition.
- `src/components/dashboard/shift-modal.tsx` — date floor, guidance, submit guard.
- `src/components/dashboard/calendar-grid.tsx` — same-day cells not eligible for new requests.
- `src/app/api/schedule/request/route.ts` — server-side lead-time rejection.
- New shared date helper used by the dashboard, modal, route, and tests.
- New Supabase migration with an insert trigger rejecting schedules dated before tomorrow (Eastern), following the existing blocked-date trigger pattern.
- No new dependencies.
