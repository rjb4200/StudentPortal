# Proposal

## Why

Issue #145 asks for weekly and monthly reports for Major Brown: how many students, how many hours, how many days each month had students, and how many active TEIs, instructors, and classes. Today these numbers only exist as scattered admin screens, so producing a report is manual and error-prone. The portal already carries a per-admin `notify_daily_report` toggle, but no report generator exists behind it, so the control is currently misleading.

## What Changes

- Generate two scheduled reports: a **weekly** recap plus 7-day lookahead, and a **monthly** recap plus next-week lookahead.
- Deliver each report by email to every active admin account that has the matching preference enabled, and record each delivery so retries cannot double-send.
- Add per-admin `notify_weekly_report` and `notify_monthly_report` preferences, surfaced as checkboxes in Account Management, and retire the unused `notify_daily_report` toggle.
- Report activity in **aggregate by training class**: class name and instructor, distinct students who rode, total hours, shift count, and distinct days. **No individual student names appear in report emails.**
- Compute hours from `schedules.start_time`/`end_time` when present, otherwise from standard windows for `full`, `day`, and `night`; exclude `custom` shifts with no times and report the excluded count.
- Send on Eastern time without new cron entries: the existing daily sweep evaluates the Eastern date and fires the weekly report on Sunday evening and the monthly report on the 1st, covering the prior month.
- Record report runs and per-recipient delivery outcomes in durable history so failures are visible and retries are idempotent.

## Capabilities

### New Capabilities

- `admin-activity-reporting`: Scheduled weekly and monthly administrative reports — period selection, aggregate activity and registry metrics, hours-by-class computation, branded email generation, opt-in recipient resolution, idempotent delivery, and lookahead coverage.

### Modified Capabilities

- `admin-account-management`: The notification recipient configuration requirement gains independently configurable weekly-report and monthly-report email preferences for active admin accounts, and drops the unused daily-report preference.

## Impact

- **Database**: `admin_accounts` gains `notify_weekly_report` and `notify_monthly_report`; `notify_daily_report` is retired. A new `report_deliveries` table records `(report_type, period_start, period_end, recipient, status, error)` with a uniqueness guard per report period.
- **Code**: new pure modules for report periods, hours, metrics, and email templates under `src/lib/`; a new branch in `src/app/api/cron/sweep/route.ts`; new checkboxes and defaults in `src/app/admin/accounts/page.tsx`; generated Supabase types.
- **Delivery**: Resend via the existing `sendEmail` helper and branded `buildEmailHtml` shell. No new cron entries and no change to `vercel.json`.
- **PII**: report emails contain class-level aggregates only, never student names.
- **No student-facing behavior changes.**
