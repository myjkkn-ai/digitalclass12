ALTER TABLE public.profiles
ADD CONSTRAINT profiles_age_range CHECK (age IS NULL OR age BETWEEN 5 AND 120);

CREATE OR REPLACE FUNCTION public.handle_new_user_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  full_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1), '')), '');
  age_text text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'age', '')), '');
  parsed_age smallint;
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

  INSERT INTO public.profiles (id, display_name, age)
  VALUES (new.id, full_name, parsed_age)
  ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      age = coalesce(EXCLUDED.age, public.profiles.age),
      updated_at = now();
  RETURN new;
END;
$$;
