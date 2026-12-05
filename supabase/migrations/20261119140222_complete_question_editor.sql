-- Complete-question editing. Additive RPCs; existing tables and IDs are retained.
-- Invoker functions deliberately preserve the existing protected admin RLS.
CREATE FUNCTION public.get_quiz_configuration()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT COALESCE(jsonb_agg(
    to_jsonb(q) || jsonb_build_object('answers', (
      SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.sort_order, a.id), '[]'::jsonb)
      FROM public.quiz_photos a WHERE a.rule_id = q.id
    )) ORDER BY q.sort_order, q.id
  ), '[]'::jsonb) FROM public.quiz_rules q;
$$;

CREATE FUNCTION public.save_quiz_question(p_question jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_id uuid := NULLIF(p_question->>'id', '')::uuid;
  v_type text := p_question->>'question_type';
  v_active boolean := COALESCE((p_question->>'is_active')::boolean, false);
  v_answers jsonb := p_question->'answers';
  v_answer jsonb;
  v_answer_id uuid;
  v_kept uuid[] := ARRAY[]::uuid[];
  v_order integer;
  v_min bigint;
  v_count integer;
  v_correct integer;
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->'app_metadata'->>'role', '') <> 'admin' THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;
  IF v_type IS NULL OR v_type NOT IN ('photo_grid', 'text_choice') THEN
    RAISE EXCEPTION 'Choose a supported question format';
  END IF;
  IF NULLIF(btrim(p_question->>'title'), '') IS NULL THEN
    RAISE EXCEPTION 'Question title is required';
  END IF;
  IF v_answers IS NULL OR jsonb_typeof(v_answers) <> 'array' THEN
    RAISE EXCEPTION 'Answers must be an array';
  END IF;
  IF v_active AND (NULLIF(btrim(p_question->>'rule_text'), '') IS NULL
    OR NULLIF(btrim(p_question->>'instruction'), '') IS NULL) THEN
    RAISE EXCEPTION 'Teaching content and question wording are required to publish';
  END IF;
  -- The same lock coordinates appends, full saves, and library reorders.
  PERFORM pg_advisory_xact_lock(7311942001);
  IF v_id IS NOT NULL THEN
    PERFORM 1 FROM public.quiz_rules WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Question no longer exists; reload the library'; END IF;
  END IF;

  FOR v_answer IN SELECT value FROM jsonb_array_elements(v_answers) LOOP
    IF jsonb_typeof(v_answer) <> 'object' THEN RAISE EXCEPTION 'Invalid answer'; END IF;
    IF v_type = 'photo_grid' AND (NULLIF(btrim(v_answer->>'label'), '') IS NULL
      OR NULLIF(btrim(v_answer->>'image_url'), '') IS NULL) THEN
      RAISE EXCEPTION 'Each photo answer needs a label and image; complete or remove it';
    END IF;
    IF v_type = 'text_choice' AND NULLIF(btrim(v_answer->>'option_text'), '') IS NULL THEN
      RAISE EXCEPTION 'Each text answer needs text; complete or remove it';
    END IF;
    IF v_active AND NULLIF(btrim(v_answer->>'reason'), '') IS NULL THEN
      RAISE EXCEPTION 'Each answer needs an explanation before publishing';
    END IF;
    v_answer_id := NULLIF(v_answer->>'id', '')::uuid;
    IF v_answer_id IS NOT NULL THEN
      IF v_answer_id = ANY(v_kept) THEN RAISE EXCEPTION 'Duplicate answer identity'; END IF;
      IF v_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.quiz_photos WHERE id = v_answer_id AND rule_id = v_id
      ) THEN RAISE EXCEPTION 'Answer does not belong to this question'; END IF;
      v_kept := array_append(v_kept, v_answer_id);
    END IF;
  END LOOP;

  SELECT count(*), count(*) FILTER (WHERE COALESCE((value->>'is_non_compliant')::boolean, false))
  INTO v_count, v_correct FROM jsonb_array_elements(v_answers)
  WHERE COALESCE((value->>'is_active')::boolean, true);
  IF v_active AND ((v_type = 'photo_grid' AND v_count NOT BETWEEN 4 AND 6)
    OR (v_type = 'text_choice' AND v_count < 2) OR v_correct = 0) THEN
    RAISE EXCEPTION 'To publish, include 4–6 photos or at least 2 text answers, with at least one correct selection';
  END IF;

  IF v_id IS NULL THEN
    SELECT COALESCE(max(sort_order), 0) + 10 INTO v_order FROM public.quiz_rules;
    INSERT INTO public.quiz_rules(title, rule_text, instruction, question_type, is_active, sort_order)
    VALUES (btrim(p_question->>'title'), COALESCE(btrim(p_question->>'rule_text'), ''),
      COALESCE(btrim(p_question->>'instruction'), ''), v_type, v_active, v_order)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.quiz_rules SET title = btrim(p_question->>'title'),
      rule_text = COALESCE(btrim(p_question->>'rule_text'), ''),
      instruction = COALESCE(btrim(p_question->>'instruction'), ''),
      question_type = v_type, is_active = v_active, updated_at = clock_timestamp()
    WHERE id = v_id;
  END IF;

  DELETE FROM public.quiz_photos WHERE rule_id = v_id AND NOT (id = ANY(v_kept));
  -- Move retained answers below every existing/target order before reassigning,
  -- avoiding collisions with the immediate (rule_id, sort_order) unique key.
  SELECT LEAST(COALESCE(min(sort_order), 0), 0)::bigint INTO v_min
    FROM public.quiz_photos WHERE rule_id = v_id;
  FOR v_answer_id IN SELECT id FROM public.quiz_photos WHERE rule_id = v_id ORDER BY sort_order, id LOOP
    v_min := v_min - 1;
    UPDATE public.quiz_photos SET sort_order = v_min::integer WHERE id = v_answer_id;
  END LOOP;
  v_order := 0;
  FOR v_answer IN SELECT value FROM jsonb_array_elements(v_answers) LOOP
    v_order := v_order + 10;
    v_answer_id := NULLIF(v_answer->>'id', '')::uuid;
    IF v_answer_id IS NULL THEN
      INSERT INTO public.quiz_photos(rule_id, label, image_url, option_text, is_non_compliant, reason, sort_order, is_active)
      VALUES (v_id, CASE WHEN v_type = 'text_choice' THEN btrim(v_answer->>'option_text') ELSE btrim(v_answer->>'label') END,
        CASE WHEN v_type = 'photo_grid' THEN btrim(v_answer->>'image_url') END,
        CASE WHEN v_type = 'text_choice' THEN btrim(v_answer->>'option_text') END,
        COALESCE((v_answer->>'is_non_compliant')::boolean, false), COALESCE(btrim(v_answer->>'reason'), ''),
        v_order, COALESCE((v_answer->>'is_active')::boolean, true));
    ELSE
      UPDATE public.quiz_photos SET
        label = CASE WHEN v_type = 'text_choice' THEN btrim(v_answer->>'option_text') ELSE btrim(v_answer->>'label') END,
        image_url = CASE WHEN v_type = 'photo_grid' THEN btrim(v_answer->>'image_url') END,
        option_text = CASE WHEN v_type = 'text_choice' THEN btrim(v_answer->>'option_text') END,
        is_non_compliant = COALESCE((v_answer->>'is_non_compliant')::boolean, false),
        reason = COALESCE(btrim(v_answer->>'reason'), ''), sort_order = v_order,
        is_active = COALESCE((v_answer->>'is_active')::boolean, true), updated_at = clock_timestamp()
      WHERE id = v_answer_id AND rule_id = v_id;
    END IF;
  END LOOP;
  RETURN (SELECT to_jsonb(q) || jsonb_build_object('answers', (
    SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.sort_order, a.id), '[]'::jsonb)
    FROM public.quiz_photos a WHERE a.rule_id = v_id
  )) FROM public.quiz_rules q WHERE q.id = v_id);
END;
$$;

CREATE FUNCTION public.reorder_quiz_questions(p_ids uuid[])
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
    OR cardinality(p_ids) <> (SELECT count(DISTINCT id) FROM unnest(p_ids) id)
    OR EXISTS (SELECT 1 FROM unnest(p_ids) id WHERE NOT EXISTS (SELECT 1 FROM public.quiz_rules q WHERE q.id = id)) THEN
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

REVOKE ALL ON FUNCTION public.get_quiz_configuration() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_quiz_configuration() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.save_quiz_question(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_quiz_question(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.reorder_quiz_questions(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_quiz_questions(uuid[]) TO authenticated;
