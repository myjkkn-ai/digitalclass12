CREATE INDEX college_directory_requests_reviewed_by_idx ON public.college_directory_requests (reviewed_by);
ALTER TABLE public.college_directory_requests ALTER COLUMN district SET NOT NULL;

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