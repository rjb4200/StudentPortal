-- Qualify the input ID so the correlated check cannot resolve it to q.id.
CREATE OR REPLACE FUNCTION public.reorder_quiz_questions(p_ids uuid[])
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE v_id uuid; v_min bigint; v_order integer := 0;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(7311942001);
  IF p_ids IS NULL OR cardinality(p_ids) <> (SELECT count(*) FROM public.quiz_rules)
    OR cardinality(p_ids) <> (SELECT count(DISTINCT input.id) FROM unnest(p_ids) AS input(id))
    OR EXISTS (SELECT 1 FROM unnest(p_ids) AS input(id)
      WHERE NOT EXISTS (SELECT 1 FROM public.quiz_rules q WHERE q.id = input.id)) THEN
    RAISE EXCEPTION 'Question list changed; reload before saving order';
  END IF;
  SELECT LEAST(COALESCE(min(sort_order), 0), 0)::bigint INTO v_min FROM public.quiz_rules;
  FOREACH v_id IN ARRAY p_ids LOOP
    v_min := v_min - 1;
    UPDATE public.quiz_rules SET sort_order = v_min::integer WHERE id = v_id;
  END LOOP;
  FOREACH v_id IN ARRAY p_ids LOOP
    v_order := v_order + 10;
    UPDATE public.quiz_rules SET sort_order = v_order, updated_at = clock_timestamp() WHERE id = v_id;
  END LOOP;
END;
$$;
