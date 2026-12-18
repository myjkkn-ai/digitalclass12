CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE TABLE public.college_directory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aishe_code text UNIQUE,
  name text NOT NULL,
  state text NOT NULL,
  district text NOT NULL,
  institution_type text,
  source_name text NOT NULL,
  source_url text,
  last_verified_at timestamptz,
  is_verified boolean NOT NULL DEFAULT false,
  is_admin_corrected boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX college_directory_name_trgm_idx ON public.college_directory USING gin (lower(name) extensions.gin_trgm_ops);
CREATE INDEX college_directory_state_district_idx ON public.college_directory (lower(state), lower(district));
CREATE INDEX college_directory_created_by_idx ON public.college_directory (created_by);
CREATE INDEX college_directory_updated_by_idx ON public.college_directory (updated_by);

ALTER TABLE public.college_directory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read the public college directory" ON public.college_directory FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins can add college directory records" ON public.college_directory FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins can correct college directory records" ON public.college_directory FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

ALTER TABLE public.profiles ADD COLUMN college_id uuid REFERENCES public.college_directory(id) ON DELETE SET NULL;
CREATE INDEX profiles_college_id_idx ON public.profiles (college_id);

CREATE TABLE public.college_directory_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  proposed_name text NOT NULL,
  state text NOT NULL,
  district text,
  supporting_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX college_directory_requests_owner_created_idx ON public.college_directory_requests (submitted_by, created_at DESC);
CREATE INDEX college_directory_requests_status_created_idx ON public.college_directory_requests (status, created_at DESC);
ALTER TABLE public.college_directory_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students and admins can read college requests" ON public.college_directory_requests FOR SELECT TO authenticated USING (submitted_by = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Students can request missing colleges" ON public.college_directory_requests FOR INSERT TO authenticated WITH CHECK (submitted_by = (select auth.uid()) AND status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL);
CREATE POLICY "Admins can review missing college requests" ON public.college_directory_requests FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.list_college_directory_states()
RETURNS TABLE(state_name text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT DISTINCT c.state
  FROM public.college_directory AS c
  ORDER BY c.state;
$$;
GRANT EXECUTE ON FUNCTION public.list_college_directory_states() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_college_directory_districts(p_state text)
RETURNS TABLE(district_name text)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT DISTINCT c.district
  FROM public.college_directory AS c
  WHERE p_state IS NOT NULL AND lower(c.state) = lower(trim(p_state))
  ORDER BY c.district;
$$;
GRANT EXECUTE ON FUNCTION public.list_college_directory_districts(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.search_college_directory(p_query text, p_state text DEFAULT NULL, p_district text DEFAULT NULL, p_limit integer DEFAULT 15)
RETURNS TABLE(id uuid, name text, state text, district text, institution_type text, aishe_code text, source_name text, source_url text, is_verified boolean)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  normalized_query text := lower(trim(coalesce(p_query, '')));
BEGIN
  IF char_length(normalized_query) < 3 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT c.id, c.name, c.state, c.district, c.institution_type, c.aishe_code, c.source_name, c.source_url, c.is_verified
  FROM public.college_directory AS c
  WHERE (lower(c.name) LIKE '%' || normalized_query || '%' OR lower(c.name) % normalized_query)
    AND (p_state IS NULL OR lower(c.state) = lower(trim(p_state)))
    AND (p_district IS NULL OR lower(c.district) = lower(trim(p_district)))
  ORDER BY
    CASE WHEN lower(c.name) = normalized_query THEN 0 WHEN lower(c.name) LIKE normalized_query || '%' THEN 1 ELSE 2 END,
    extensions.similarity(lower(c.name), normalized_query) DESC,
    c.name
  LIMIT least(greatest(coalesce(p_limit, 15), 1), 50);
END;
$$;
GRANT EXECUTE ON FUNCTION public.search_college_directory(text, text, text, integer) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.import_college_directory_batch(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  affected integer;
BEGIN
  IF NOT (select public.has_role((select auth.uid()), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) < 1 OR jsonb_array_length(p_rows) > 1000 THEN
    RAISE EXCEPTION 'Import batches must contain between 1 and 1000 records.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(aishe_code text, name text, state text, district text)
    WHERE nullif(trim(r.aishe_code), '') IS NULL OR nullif(trim(r.name), '') IS NULL OR nullif(trim(r.state), '') IS NULL OR nullif(trim(r.district), '') IS NULL
  ) THEN
    RAISE EXCEPTION 'Every AISHE record must include a code, college name, state, and district.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.college_directory (aishe_code, name, state, district, institution_type, source_name, source_url, last_verified_at, is_verified, is_admin_corrected, updated_at)
  SELECT trim(r.aishe_code), trim(r.name), trim(r.state), trim(r.district), nullif(trim(r.institution_type), ''), trim(r.source_name), nullif(trim(r.source_url), ''), now(), true, false, now()
  FROM jsonb_to_recordset(p_rows) AS r(aishe_code text, name text, state text, district text, institution_type text, source_name text, source_url text)
  ON CONFLICT (aishe_code) DO UPDATE
  SET name = EXCLUDED.name,
      state = EXCLUDED.state,
      district = EXCLUDED.district,
      institution_type = EXCLUDED.institution_type,
      source_name = EXCLUDED.source_name,
      source_url = EXCLUDED.source_url,
      last_verified_at = now(),
      is_verified = true,
      updated_at = now()
  WHERE public.college_directory.is_admin_corrected = false;

  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;
GRANT EXECUTE ON FUNCTION public.import_college_directory_batch(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_college_directory_request(p_request_id uuid, p_decision text, p_review_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, extensions
AS $$
DECLARE
  request_row public.college_directory_requests%ROWTYPE;
BEGIN
  IF NOT (select public.has_role((select auth.uid()), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Administrator access is required.' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'Decision must be approve or reject.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO request_row
  FROM public.college_directory_requests
  WHERE id = p_request_id
  FOR UPDATE;
  IF NOT FOUND OR request_row.status <> 'pending' THEN
    RAISE EXCEPTION 'This college request is no longer pending.' USING ERRCODE = '22023';
  END IF;

  IF p_decision = 'approve' THEN
    INSERT INTO public.college_directory (name, state, district, source_name, source_url, last_verified_at, is_verified, created_by, updated_by)
    VALUES (request_row.proposed_name, request_row.state, coalesce(nullif(trim(request_row.district), ''), 'Not provided'), 'Admin-reviewed student request', request_row.supporting_url, now(), true, (select auth.uid()), (select auth.uid()));
  END IF;

  UPDATE public.college_directory_requests
  SET status = CASE WHEN p_decision = 'approve' THEN 'approved' ELSE 'rejected' END,
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_note = nullif(trim(coalesce(p_review_note, '')), ''),
      updated_at = now()
  WHERE id = p_request_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.review_college_directory_request(uuid, text, text) TO authenticated;