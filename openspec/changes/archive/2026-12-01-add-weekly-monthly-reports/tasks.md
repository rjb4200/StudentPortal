# Tasks

## 1. Schema and generated types

- [x] 1.1 Add a migration that adds `notify_weekly_report` and `notify_monthly_report` to `admin_accounts` (default `false`) and drops `notify_daily_report`; apply it in the Supabase SQL editor and verify the columns match with a schema query
- [x] 1.2 Add a migration creating `report_deliveries` (`report_type`, `period_start`, `period_end`, `recipient_email`, `status`, `error`, timestamps) with RLS enabled for admin-only access and a unique constraint on `(report_type, period_start, recipient_email)`; verify a duplicate insert is rejected
- [x] 1.3 Update `src/lib/supabase/database.types.ts` for the new columns and table; verify `npm run build` type-checks

## 2. Period and hour primitives

- [x] 2.1 Implement `src/lib/report-period.ts` for Eastern date math, weekly/monthly period bounds, due-report selection, and monthly-over-weekly precedence; verify unit tests cover Sunday, the 1st, a 1st-on-Sunday collision, and a DST transition
- [x] 2.2 Implement `src/lib/report-hours.ts` for explicit-time hours, a 12-hour standard fallback for `full`/`day`/`night` (no 24-hour rotations), cross-midnight handling, equal-time zero hours, and excluded `custom` shifts; verify unit tests cover each branch

## 3. Metrics aggregation

- [x] 3.1 Implement activity and hours-by-class aggregation in `src/lib/report-metrics.ts`, counting only approved shifts and distinct students, grouping by training class with an "Unassigned" bucket and descending hours order; verify unit tests assert counts, totals, and ordering
- [x] 3.2 Implement roster, registry, and evaluation snapshot metrics in `src/lib/report-metrics.ts`, using ride-time window overlap for class activity; verify unit tests assert certified/pending/expired, active site/instructor counts, window-based class counts, evaluation count, average rating, and flagged count
- [x] 3.3 Implement lookahead coverage in `src/lib/report-metrics.ts`, separating approved coverage from pending requests, marking blocked days, flagging days over the preceptor pool, and noting classes whose window ends; verify unit tests cover each case

## 4. Report email templates

- [x] 4.1 Implement the weekly template in `src/lib/report-email.ts` using the branded shell with recap, hours-by-class, class-windows, lookahead, and the scheduled-hours disclaimer; verify a unit test asserts subject, period, sections, and that a seeded student name never appears
- [x] 4.2 Implement the monthly template in `src/lib/report-email.ts` with activity, roster, registry, evaluation, hours-by-class, class-windows, and next-week sections; verify a unit test asserts all sections and the absence of student names

## 5. Delivery runner

- [x] 5.1 Implement recipient resolution and per-recipient delivery in `src/lib/report-runner.ts`, sending individually to active admins with the matching preference and recording each result in `report_deliveries`; verify unit tests cover opt-in filtering, inactive exclusion, and error recording
- [x] 5.2 Implement idempotent retry behavior in `src/lib/report-runner.ts`, skipping recipients already marked sent and retrying only failed ones, and record a skipped run when no recipients are enabled; verify unit tests cover duplicate prevention, partial retry, and the skipped case

## 6. Sweep integration

- [x] 6.1 Wire the Eastern date gate and dynamic report import into `src/app/api/cron/sweep/route.ts` with failure isolation and a report entry in the job summary; verify the sweep route test covers weekly, monthly, collision, and report-failure cases
- [x] 6.2 Confirm repeated sweep invocations for the same Eastern date send no duplicate email by checking delivery history; verify with a route test that runs the same day twice

## 7. Account Management preferences

- [x] 7.1 Replace the daily-report checkbox with weekly and monthly report checkboxes in `src/app/admin/accounts/page.tsx` for new-admin defaults, edit forms, and save payloads; verify the new fields appear and save by inspecting the form state and running `npm run build`
- [x] 7.2 Update `src/app/api/admin/provision-account/route.ts` to accept and persist `notifyWeeklyReport` and `notifyMonthlyReport` and stop accepting the daily-report field; verify `npm run test` and `npm run build`

## 8. Integration verification

- [x] 8.1 Run `npm run test` and `npm run build` and confirm both pass with the new report modules and sweep branch
- [x] 8.2 Invoke the sweep against a mocked Eastern date with one opted-in admin and confirm exactly one email per enabled admin plus matching `report_deliveries` rows, then re-run and confirm no second email

## 9. Corrections: 12-hour shifts and ride-time class activity

- [x] 9.1 Replace the 24-hour `full` fallback with a 12-hour standard for `full`/`day`/`night`, treat equal times as zero hours, and document the 07:00–22:00 maximum; verify unit tests assert the fallback is never 24 hours
- [x] 9.2 Replace registry-status class counting with ride-time window overlap, and add opening-soon/closing-soon class lists using a 14-day horizon; verify unit tests cover overlap, opening, closing, and excluded statuses
- [x] 9.3 Render the class-windows section in both report emails and feed the window-based active count into the monthly registry snapshot; verify email tests assert the section and re-run the full suite

## Workflow follow-up

- Archive the change after review and verification are complete.
