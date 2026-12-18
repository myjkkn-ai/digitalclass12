CREATE INDEX college_directory_aishe_code_trgm_idx ON public.college_directory USING gin (lower(aishe_code) extensions.gin_trgm_ops) WHERE aishe_code IS NOT NULL;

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
$$;