DROP POLICY IF EXISTS "Signed-in users can read the college directory" ON public.college_directory;
CREATE POLICY "Admins can read college directory records" ON public.college_directory
FOR SELECT TO authenticated
USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.list_college_directory_states()
RETURNS TABLE(state_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT DISTINCT c.state
  FROM public.college_directory AS c
  WHERE auth.uid() IS NOT NULL
  ORDER BY c.state;
$function$;

CREATE OR REPLACE FUNCTION public.list_college_directory_districts(p_state text)
RETURNS TABLE(district_name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT DISTINCT c.district
  FROM public.college_directory AS c
  WHERE auth.uid() IS NOT NULL
    AND p_state IS NOT NULL
    AND lower(c.state) = lower(trim(p_state))
  ORDER BY c.district;
$function$;

CREATE OR REPLACE FUNCTION public.search_college_directory(p_query text, p_state text DEFAULT NULL, p_district text DEFAULT NULL, p_limit integer DEFAULT 15)
RETURNS TABLE(id uuid, name text, state text, district text, institution_type text, aishe_code text, source_name text, source_url text, is_verified boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  normalized_query text := lower(trim(coalesce(p_query, '')));
BEGIN
  IF auth.uid() IS NULL OR char_length(normalized_query) < 3 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT c.id, c.name, c.state, c.district, c.institution_type, c.aishe_code, c.source_name, c.source_url, c.is_verified
  FROM public.college_directory AS c
  WHERE (
      lower(c.name) LIKE '%' || normalized_query || '%'
      OR normalized_query OPERATOR(extensions.<%) lower(c.name)
      OR lower(coalesce(c.aishe_code, '')) LIKE '%' || normalized_query || '%'
    )
    AND (p_state IS NULL OR lower(c.state) = lower(trim(p_state)))
    AND (p_district IS NULL OR lower(c.district) = lower(trim(p_district)))
  ORDER BY
    CASE WHEN lower(c.name) = normalized_query THEN 0 WHEN lower(coalesce(c.aishe_code, '')) = normalized_query THEN 1 WHEN lower(c.name) LIKE normalized_query || '%' THEN 2 ELSE 3 END,
    extensions.word_similarity(normalized_query, lower(c.name)) DESC,
    extensions.similarity(lower(c.name), normalized_query) DESC,
    c.name
  LIMIT least(greatest(coalesce(p_limit, 15), 1), 50);
END;
$function$;

REVOKE ALL ON FUNCTION public.list_college_directory_states() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_college_directory_districts(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.search_college_directory(text, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_college_directory_states() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_college_directory_districts(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.search_college_directory(text, text, text, integer) TO authenticated, service_role;