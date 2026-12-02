# Design

## Context

See `proposal.md` for motivation and `specs/admin-activity-reporting/spec.md` for the behavior contract.

Current constraints that shape the approach:

- `vercel.json` already defines two cron jobs (`/api/cron/sweep` at 00:00 UTC and `/api/cron/shift-reminders` at 18:00 UTC). That is the Vercel Hobby ceiling of two daily jobs, so adding weekly/monthly cron entries may not be deployable.
- The daily sweep fires at 00:00 UTC, which is the previous calendar day at roughly 19:00–20:00 Eastern. Any Eastern-date gate therefore fires in the evening of that Eastern date, regardless of daylight saving.
- Email infrastructure already exists: `sendEmail` in `src/lib/email.ts` (Resend, 5s timeout, attachments supported) and the branded `buildEmailHtml` shell in `src/lib/email-html.ts`.
- The "email all opted-in admins" pattern already exists in `src/app/api/notify/onboarding-complete/route.ts` and `flagged-evaluation/route.ts`.
- Durable job history exists in `system_job_runs`, written by the sweep.
- Activity lives in `schedules` (`date`, `start_time`, `end_time`, `shift_type`, `status`, `student_id`); students link to `training_classes` via `students.training_class_id`; classes link to `training_sites` (TEIs) and `instructors`.
- Preceptor coverage can reuse `poolForDate` / `availablePreceptorsForDate` from `src/lib/preceptor-rotation.ts` and `schedule_blocks` for blocked days.
- There is no attendance model and no `students.approved_at`; hours are scheduled hours, and approval dates cannot be reconstructed.

## Goals / Non-Goals

**Goals:**

- Produce deterministic weekly and monthly reports from existing tables, with no new cron entries.
- Keep report logic pure and unit-testable, separate from delivery wiring.
- Guarantee one delivery per recipient per period, with retries limited to failed recipients.
- Keep report emails free of student PII (aggregate only).

**Non-Goals:**

- An in-app report page, CSV export, or per-student detail. The email is the only output.
- Attendance verification or no-show reporting beyond existing aggregate fields.
- Changing student-facing behavior, the scheduling flow, or the shift reminder cron.

## Decisions

### Gate reports inside the existing daily sweep

The sweep computes the Eastern calendar date and branches: Sunday sends weekly, the 1st sends monthly, and the 1st wins when both apply. The report import is dynamic, following the existing First Due pattern, so tests can exercise the sweep without loading server-only report code.

*Alternatives:* dedicated weekly/monthly cron entries (blocked on Hobby limits and require plan verification); an external scheduler such as GitHub Actions or `pg_cron` (more moving parts and another secret to manage). Date gating is the smallest change that works today and stays correct if the trigger is swapped later.

### Compute periods in Eastern local time, never by offset

Period boundaries and the send-day gate are derived from the Eastern calendar date. Because the sweep always lands in the evening Eastern, the date is unambiguous under both EST and EDT. Weekly recap = the seven days ending today; weekly lookahead = the next seven days. Monthly = the previous calendar month; monthly lookahead = the coming seven days.

*Alternatives:* UTC boundaries (reports would be off by one day for evening activity); fixed UTC offsets (break at DST).

### Hours: explicit times first, then a fixed 12-hour fallback

A pure helper returns hours for a schedule: use `start_time`/`end_time` when both exist; otherwise any `full`, `day`, or `night` shift contributes 12 hours, because students never work 24-hour rotations. `custom` without times is excluded and counted. An end earlier than start crosses midnight; equal times contribute zero. The maximum student window is 07:00–22:00 (15 hours), enforced by the scheduling form rather than recomputed here.

*Alternatives:* a 24-hour `full` default (rejected — no student 24-hour rotations); skip all rows without times (undercounts legacy data); store default times on write (does not help historical rows). The constants live in one module so the fallback can change without touching report assembly.

### Aggregate by class, never by student, in email

The metrics layer groups approved shifts by `students.training_class_id` and returns class name, instructor, distinct student count, hours, shift count, and distinct day count, ordered by hours descending. Null class maps to an "Unassigned" row. No student name is ever passed to the email layer.

*Alternatives:* per-student rows (explicitly rejected by the user); per-TEI rollups (possible later, not requested).

### Class activity comes from ride-time windows

A separate helper classifies classes by their `class_start_date`/`ride_time_end_date`, not `status`. "Active" means the window overlaps the report period, so a class that ran during the month counts even if its registry status has since changed. "Opening soon" and "Closing soon" use the report date plus a 14-day horizon. Archived and rejected classes are excluded. The same summary feeds both the monthly registry count and a class-windows section in both emails.

*Alternatives:* registry `status = 'active'` (does not reflect whether the class is actually running); current-date-only activity (misses classes that ran earlier in a monthly period).

### One delivery row per recipient per period

A new `report_deliveries` table records `report_type`, `period_start`, `period_end`, `recipient_email`, `status` (`sent` / `failed` / `skipped`), `error`, and timestamps, with a uniqueness constraint on `(report_type, period_start, recipient_email)`. Before sending, the runner loads existing successful rows and skips those recipients; failed recipients are retried on a later run. A skipped run with no enabled recipients is recorded once for the period.

*Alternatives:* reuse `system_job_runs` (unconstrained and generic, no per-recipient state); a single "last sent" setting (loses failure granularity).

### Isolate report failures from the sweep

Report generation and delivery run in a try/catch that records the error and returns it in the sweep summary, like the First Due branch. A reporting failure must never fail the expiration sweep or the job run record.

### Module boundaries

- `src/lib/report-period.ts` — Eastern date math, period bounds, due report selection.
- `src/lib/report-hours.ts` — hour computation and standard windows.
- `src/lib/report-metrics.ts` — activity, snapshot, hours-by-class, and lookahead aggregation.
- `src/lib/report-email.ts` — weekly and monthly templates using `buildEmailHtml`.
- `src/lib/report-runner.ts` — recipient resolution, delivery records, sending.
- `src/app/api/cron/sweep/route.ts` — date gate and dynamic invocation only.

## Risks / Trade-offs

- **Scheduled hours are not attendance** → Every report states that hours are scheduled, and the design avoids claiming attendance.
- **The 12-hour fallback may still misprice an unusual legacy row** → The fallback is isolated; explicit times always win, and excluded shifts are counted so gaps are visible.
- **Ride-time windows can overlap periods in complex ways** → Active means period overlap, which is deliberate for a month-in-review; opening/closing lists are relative to the send date so forward-looking entries are not lost.
- **Missing or reassigned training class distorts class grouping** → Nulls land in "Unassigned"; grouping uses the student's current class, which is acceptable for a period report but can misattribute a mid-period reassignment. Documented in the report as a limitation only if observed.
- **Hobby timing means an evening send** → Accepted by the user; weekly arrives Sunday evening and monthly on the 1st evening.
- **Email size with many classes** → Aggregate rows keep the message small; if class count grows, the template stays table-per-class and remains bounded.
- **Sweep duration** → A handful of batched reads plus sequential sends per recipient; delivery is capped by the number of active admins. Failures are isolated per recipient.
- **Duplicate sends** → Prevented by the per-recipient uniqueness guard, not by trusting cron idempotency.

## Migration Plan

1. Add `notify_weekly_report` and `notify_monthly_report` to `admin_accounts` (default `false`); stop reading `notify_daily_report` and drop it from the editor.
2. Create `report_deliveries` with RLS enabled and admin-only/service-role access; add the per-period-per-recipient uniqueness constraint.
3. Apply the migration in the Supabase SQL editor and refresh `database.types.ts`.
4. Deploy code with both preferences defaulting off, so no email is sent until an admin opts in.
5. Verify by invoking the sweep with the cron secret and confirming a skipped run, then enabling one admin and confirming a single delivery.
6. Rollback: disable the preferences or revert the sweep branch; delivery history remains harmless.

## Open Questions

- Whether an in-app report preview or CSV export is wanted later; both are intentionally out of scope.
- Whether the 14-day "soon" horizon should differ weekly vs monthly; one constant keeps the first version simple.
