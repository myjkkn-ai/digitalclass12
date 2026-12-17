CREATE TABLE public.student_skill_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  skill_id uuid NOT NULL REFERENCES public.student_skills(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  previous_percentage smallint,
  current_percentage smallint NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_skill_progress_previous_range CHECK (previous_percentage IS NULL OR previous_percentage BETWEEN 0 AND 100),
  CONSTRAINT student_skill_progress_current_range CHECK (current_percentage BETWEEN 0 AND 100)
);

CREATE INDEX student_skill_progress_profile_recorded_idx ON public.student_skill_progress (profile_id, recorded_at DESC);
CREATE INDEX student_skill_progress_skill_recorded_idx ON public.student_skill_progress (skill_id, recorded_at DESC);

ALTER TABLE public.student_skill_progress ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE public.student_skill_progress TO authenticated;

CREATE POLICY student_skill_progress_select_owner_or_admin
ON public.student_skill_progress FOR SELECT TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.record_student_skill_progress()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.student_skill_progress (skill_id, profile_id, previous_percentage, current_percentage)
    VALUES (NEW.id, NEW.profile_id, NULL, NEW.self_assessed_percentage);
  ELSIF NEW.self_assessed_percentage IS DISTINCT FROM OLD.self_assessed_percentage THEN
    INSERT INTO public.student_skill_progress (skill_id, profile_id, previous_percentage, current_percentage)
    VALUES (NEW.id, NEW.profile_id, OLD.self_assessed_percentage, NEW.self_assessed_percentage);
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER record_student_skill_progress
AFTER INSERT OR UPDATE OF self_assessed_percentage ON public.student_skills
FOR EACH ROW EXECUTE FUNCTION public.record_student_skill_progress();