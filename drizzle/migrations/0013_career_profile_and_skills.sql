ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone_number text,
  ADD COLUMN IF NOT EXISTS date_of_birth date,
  ADD COLUMN IF NOT EXISTS gender text,
  ADD COLUMN IF NOT EXISTS college_name text,
  ADD COLUMN IF NOT EXISTS degree text,
  ADD COLUMN IF NOT EXISTS department text,
  ADD COLUMN IF NOT EXISTS graduation_year smallint,
  ADD COLUMN IF NOT EXISTS current_academic_year smallint,
  ADD COLUMN IF NOT EXISTS current_semester smallint,
  ADD COLUMN IF NOT EXISTS gpa_value numeric(5,2),
  ADD COLUMN IF NOT EXISTS gpa_scale numeric(5,2),
  ADD COLUMN IF NOT EXISTS percentage numeric(5,2),
  ADD COLUMN IF NOT EXISTS backlogs smallint,
  ADD COLUMN IF NOT EXISTS current_location text,
  ADD COLUMN IF NOT EXISTS career_objective text,
  ADD COLUMN IF NOT EXISTS linkedin_url text,
  ADD COLUMN IF NOT EXISTS github_url text,
  ADD COLUMN IF NOT EXISTS portfolio_url text,
  ADD COLUMN IF NOT EXISTS career_interests text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS preferred_locations text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS location_recommendations_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_graduation_year_range CHECK (graduation_year IS NULL OR graduation_year BETWEEN 1970 AND 2200),
  ADD CONSTRAINT profiles_academic_year_range CHECK (current_academic_year IS NULL OR current_academic_year BETWEEN 1 AND 12),
  ADD CONSTRAINT profiles_semester_range CHECK (current_semester IS NULL OR current_semester BETWEEN 1 AND 20),
  ADD CONSTRAINT profiles_gpa_range CHECK ((gpa_value IS NULL AND gpa_scale IS NULL) OR (gpa_value >= 0 AND gpa_scale > 0 AND gpa_value <= gpa_scale)),
  ADD CONSTRAINT profiles_percentage_range CHECK (percentage IS NULL OR percentage BETWEEN 0 AND 100),
  ADD CONSTRAINT profiles_backlogs_nonnegative CHECK (backlogs IS NULL OR backlogs >= 0),
  ADD CONSTRAINT profiles_phone_length CHECK (phone_number IS NULL OR char_length(phone_number) <= 40),
  ADD CONSTRAINT profiles_gender_length CHECK (gender IS NULL OR char_length(gender) <= 60),
  ADD CONSTRAINT profiles_career_objective_length CHECK (career_objective IS NULL OR char_length(career_objective) <= 2000);

CREATE OR REPLACE FUNCTION public.validate_student_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  IF NEW.date_of_birth IS NOT NULL AND NEW.date_of_birth > CURRENT_DATE THEN
    RAISE EXCEPTION 'Date of birth cannot be in the future.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER validate_student_profile_fields
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.validate_student_profile_fields();

CREATE TABLE public.student_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  skill_name text NOT NULL,
  category text NOT NULL DEFAULT 'technical',
  self_assessed_percentage smallint NOT NULL DEFAULT 0,
  years_experience numeric(4,1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_skills_name_valid CHECK (char_length(btrim(skill_name)) BETWEEN 1 AND 100),
  CONSTRAINT student_skills_category_valid CHECK (category IN ('technical', 'non_technical', 'domain')),
  CONSTRAINT student_skills_self_score_range CHECK (self_assessed_percentage BETWEEN 0 AND 100),
  CONSTRAINT student_skills_experience_range CHECK (years_experience IS NULL OR years_experience BETWEEN 0 AND 80)
);

CREATE INDEX student_skills_profile_id_idx ON public.student_skills (profile_id);
CREATE UNIQUE INDEX student_skills_profile_name_unique ON public.student_skills (profile_id, lower(skill_name));

ALTER TABLE public.student_skills ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_skills TO authenticated;

CREATE POLICY student_skills_select_owner_or_admin
ON public.student_skills FOR SELECT TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_skills_insert_owner_or_admin
ON public.student_skills FOR INSERT TO authenticated
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_skills_update_owner_or_admin
ON public.student_skills FOR UPDATE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_skills_delete_owner_or_admin
ON public.student_skills FOR DELETE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  full_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1), '')), '');
  age_text text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'age', '')), '');
  birth_text text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'date_of_birth', '')), '');
  parsed_age smallint;
  parsed_birth date;
BEGIN
  IF full_name IS NULL OR char_length(full_name) > 100 THEN
    RAISE EXCEPTION 'A valid full name is required.';
  END IF;

  IF age_text IS NOT NULL THEN
    IF age_text !~ '^[0-9]{1,3}$' THEN
      RAISE EXCEPTION 'Age must be a whole number.';
    END IF;
    parsed_age := age_text::smallint;
    IF parsed_age < 5 OR parsed_age > 120 THEN
      RAISE EXCEPTION 'Age must be between 5 and 120.';
    END IF;
  END IF;

  IF birth_text IS NOT NULL THEN
    IF birth_text !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Date of birth must use YYYY-MM-DD format.';
    END IF;
    parsed_birth := birth_text::date;
    IF parsed_birth > CURRENT_DATE THEN
      RAISE EXCEPTION 'Date of birth cannot be in the future.';
    END IF;
    IF parsed_age IS NULL THEN
      parsed_age := date_part('year', age(CURRENT_DATE, parsed_birth))::smallint;
      IF parsed_age < 5 OR parsed_age > 120 THEN
        RAISE EXCEPTION 'Date of birth must produce an age between 5 and 120.';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.profiles (
    id, display_name, age, phone_number, date_of_birth, gender, college_name, degree,
    department, graduation_year, current_academic_year, current_semester,
    gpa_value, gpa_scale, percentage, backlogs, career_objective, linkedin_url,
    github_url, portfolio_url
  ) VALUES (
    new.id, full_name, parsed_age,
    nullif(btrim(new.raw_user_meta_data ->> 'phone_number'), ''), parsed_birth,
    nullif(btrim(new.raw_user_meta_data ->> 'gender'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'college_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'degree'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'department'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'graduation_year'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'current_academic_year'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'current_semester'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'gpa_value'), '')::numeric,
    nullif(btrim(new.raw_user_meta_data ->> 'gpa_scale'), '')::numeric,
    nullif(btrim(new.raw_user_meta_data ->> 'percentage'), '')::numeric,
    nullif(btrim(new.raw_user_meta_data ->> 'backlogs'), '')::smallint,
    nullif(btrim(new.raw_user_meta_data ->> 'career_objective'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'linkedin_url'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'github_url'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'portfolio_url'), '')
  )
  ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      age = coalesce(EXCLUDED.age, public.profiles.age),
      phone_number = coalesce(EXCLUDED.phone_number, public.profiles.phone_number),
      date_of_birth = coalesce(EXCLUDED.date_of_birth, public.profiles.date_of_birth),
      gender = coalesce(EXCLUDED.gender, public.profiles.gender),
      college_name = coalesce(EXCLUDED.college_name, public.profiles.college_name),
      degree = coalesce(EXCLUDED.degree, public.profiles.degree),
      department = coalesce(EXCLUDED.department, public.profiles.department),
      graduation_year = coalesce(EXCLUDED.graduation_year, public.profiles.graduation_year),
      current_academic_year = coalesce(EXCLUDED.current_academic_year, public.profiles.current_academic_year),
      current_semester = coalesce(EXCLUDED.current_semester, public.profiles.current_semester),
      gpa_value = coalesce(EXCLUDED.gpa_value, public.profiles.gpa_value),
      gpa_scale = coalesce(EXCLUDED.gpa_scale, public.profiles.gpa_scale),
      percentage = coalesce(EXCLUDED.percentage, public.profiles.percentage),
      backlogs = coalesce(EXCLUDED.backlogs, public.profiles.backlogs),
      career_objective = coalesce(EXCLUDED.career_objective, public.profiles.career_objective),
      linkedin_url = coalesce(EXCLUDED.linkedin_url, public.profiles.linkedin_url),
      github_url = coalesce(EXCLUDED.github_url, public.profiles.github_url),
      portfolio_url = coalesce(EXCLUDED.portfolio_url, public.profiles.portfolio_url),
      updated_at = now();
  RETURN new;
END;
$function$;