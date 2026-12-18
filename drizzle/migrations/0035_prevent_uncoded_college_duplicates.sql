CREATE INDEX college_directory_name_state_district_idx ON public.college_directory (lower(name), lower(state), lower(district));

CREATE OR REPLACE FUNCTION public.prevent_duplicate_unkeyed_college_directory()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.aishe_code := nullif(trim(NEW.aishe_code), '');
  IF NEW.aishe_code IS NULL AND EXISTS (
    SELECT 1
    FROM public.college_directory AS existing
    WHERE existing.id IS DISTINCT FROM NEW.id
      AND lower(regexp_replace(trim(existing.name), '\\s+', ' ', 'g')) = lower(regexp_replace(trim(NEW.name), '\\s+', ' ', 'g'))
      AND lower(trim(existing.state)) = lower(trim(NEW.state))
      AND lower(trim(existing.district)) = lower(trim(NEW.district))
  ) THEN
    RAISE EXCEPTION 'A college with this name and location already exists. Search for that record instead.' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER college_directory_prevent_duplicate_unkeyed
BEFORE INSERT OR UPDATE OF aishe_code, name, state, district ON public.college_directory
FOR EACH ROW EXECUTE FUNCTION public.prevent_duplicate_unkeyed_college_directory();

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
    IF EXISTS (
      SELECT 1 FROM public.college_directory AS existing
      WHERE lower(regexp_replace(trim(existing.name), '\\s+', ' ', 'g')) = lower(regexp_replace(trim(request_row.proposed_name), '\\s+', ' ', 'g'))
        AND lower(trim(existing.state)) = lower(trim(request_row.state))
        AND lower(trim(existing.district)) = lower(trim(request_row.district))
    ) THEN
      RAISE EXCEPTION 'A matching college is already in the directory. Search for it instead of adding another record.' USING ERRCODE = '23505';
    END IF;
    INSERT INTO public.college_directory (name, state, district, source_name, source_url, last_verified_at, is_verified, created_by, updated_by)
    VALUES (request_row.proposed_name, request_row.state, request_row.district, 'Admin-reviewed student request', request_row.supporting_url, now(), true, (select auth.uid()), (select auth.uid()));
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