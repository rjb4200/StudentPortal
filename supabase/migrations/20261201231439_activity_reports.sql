-- Weekly and monthly administrative activity reports.
--   1. Add per-admin weekly/monthly report preferences and retire the unused daily toggle.
--   2. Add durable per-recipient report delivery history for idempotent sends.

-- 1. Admin report preferences.
alter table public.admin_accounts
  add column if not exists notify_weekly_report boolean not null default false,
  add column if not exists notify_monthly_report boolean not null default false;

alter table public.admin_accounts
  drop column if exists notify_daily_report;

-- 2. Report delivery history.
create table if not exists public.report_deliveries (
  id uuid primary key default gen_random_uuid(),
  report_type text not null,
  period_start date not null,
  period_end date not null,
  recipient_email text not null,
  status text not null default 'pending',
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint report_deliveries_report_type_check check (report_type in ('weekly', 'monthly')),
  constraint report_deliveries_status_check check (status in ('pending', 'sent', 'failed', 'skipped')),
  constraint report_deliveries_period_check check (period_end >= period_start),
  constraint report_deliveries_unique_recipient unique (report_type, period_start, recipient_email)
);

create index if not exists idx_report_deliveries_period
  on public.report_deliveries (report_type, period_start);

alter table public.report_deliveries enable row level security;

create policy "Admins can read report deliveries" on public.report_deliveries
  for select to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
