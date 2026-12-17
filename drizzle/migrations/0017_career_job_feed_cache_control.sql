CREATE TABLE public.job_feed_refresh_state (
  id smallint PRIMARY KEY DEFAULT 1,
  next_refresh_after timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  CONSTRAINT job_feed_refresh_state_singleton CHECK (id = 1)
);

INSERT INTO public.job_feed_refresh_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
REVOKE ALL ON TABLE public.job_feed_refresh_state FROM anon, authenticated;