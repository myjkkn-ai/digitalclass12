ALTER TABLE public.profiles
  ADD COLUMN current_location_details jsonb,
  ADD COLUMN preferred_location_details jsonb;

ALTER TABLE public.student_skills
  ADD COLUMN self_rating smallint;

UPDATE public.student_skills
SET self_rating = greatest(1, least(5, round(self_assessed_percentage::numeric / 20.0)::smallint))
WHERE self_rating IS NULL;

ALTER TABLE public.student_skills
  ALTER COLUMN self_rating SET DEFAULT 3,
  ALTER COLUMN self_rating SET NOT NULL;

ALTER TABLE public.student_skills
  ADD CONSTRAINT student_skills_self_rating_range
  CHECK (self_rating BETWEEN 1 AND 5);

COMMENT ON COLUMN public.profiles.current_location_details IS 'Structured data from the student-selected location suggestion; current_location remains the display label for existing features.';
COMMENT ON COLUMN public.profiles.preferred_location_details IS 'Structured data from student-selected preferred location suggestions; preferred_locations remains the display label list for existing features.';
COMMENT ON COLUMN public.student_skills.self_rating IS 'Student-selected self-rating from 1 to 5 stars; percentage remains available for matching and progress calculations.';