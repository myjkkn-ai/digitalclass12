CREATE OR REPLACE FUNCTION public.student_feedback_admin_metrics()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH totals AS (
    SELECT
      count(*)::bigint AS total_feedback,
      coalesce(round(avg(rating)::numeric, 2), 0) AS average_rating,
      count(*) FILTER (WHERE status = 'pending')::bigint AS pending_count,
      count(*) FILTER (WHERE status = 'reviewed')::bigint AS reviewed_count,
      count(*) FILTER (WHERE status = 'resolved')::bigint AS resolved_count
    FROM public.student_feedback
  ),
  month_series AS (
    SELECT date_trunc('month', current_date)::date - (interval '1 month' * step) AS month_start
    FROM generate_series(11, 0, -1) AS step
  ),
  monthly_counts AS (
    SELECT date_trunc('month', created_at)::date AS month_start, count(*)::bigint AS total
    FROM public.student_feedback
    WHERE created_at >= date_trunc('month', current_date)::date - interval '11 months'
    GROUP BY date_trunc('month', created_at)::date
  ),
  rating_series AS (
    SELECT generate_series(1, 5)::smallint AS rating
  ),
  rating_counts AS (
    SELECT rating, count(*)::bigint AS total
    FROM public.student_feedback
    GROUP BY rating
  )
  SELECT jsonb_build_object(
    'totalFeedback', totals.total_feedback,
    'averageRating', totals.average_rating,
    'pending', totals.pending_count,
    'reviewed', totals.reviewed_count,
    'resolved', totals.resolved_count,
    'feedbackByMonth', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object('label', to_char(month_series.month_start, 'Mon YY'), 'value', coalesce(monthly_counts.total, 0))
        ORDER BY month_series.month_start
      )
      FROM month_series
      LEFT JOIN monthly_counts USING (month_start)
    ), '[]'::jsonb),
    'ratingDistribution', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object('label', rating_series.rating || ' stars', 'value', coalesce(rating_counts.total, 0))
        ORDER BY rating_series.rating
      )
      FROM rating_series
      LEFT JOIN rating_counts USING (rating)
    ), '[]'::jsonb)
  )
  FROM totals;
$$;

REVOKE ALL ON FUNCTION public.student_feedback_admin_metrics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.student_feedback_admin_metrics() TO service_role;