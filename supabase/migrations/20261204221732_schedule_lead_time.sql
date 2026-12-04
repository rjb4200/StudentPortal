-- Reject new schedules dated before tomorrow in Eastern Time.
-- Mirrors the blocked-date trigger in 20260718125223_schedule_blocks.sql so
-- every insert path, including service-role writers, shares one rule.

CREATE OR REPLACE FUNCTION public.reject_schedule_before_lead_time()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.date < ((now() AT TIME ZONE 'America/New_York')::date + 1) THEN
    RAISE EXCEPTION 'Shifts may be scheduled for tomorrow or later.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reject_schedule_before_lead_time ON public.schedules;
CREATE TRIGGER reject_schedule_before_lead_time
  BEFORE INSERT ON public.schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_schedule_before_lead_time();
