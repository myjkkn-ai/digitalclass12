CREATE OR REPLACE FUNCTION public.validate_student_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  IF NEW.date_of_birth IS NOT NULL AND NEW.date_of_birth > CURRENT_DATE THEN
    RAISE EXCEPTION 'Date of birth cannot be in the future.';
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.display_name IS DISTINCT FROM OLD.display_name THEN
    IF char_length(btrim(coalesce(NEW.display_name, ''))) NOT BETWEEN 2 AND 100 THEN
      RAISE EXCEPTION 'Display name must contain between 2 and 100 characters.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.phone_number IS DISTINCT FROM OLD.phone_number
     AND NEW.phone_number IS NOT NULL AND btrim(NEW.phone_number) <> '' THEN
    IF char_length(NEW.phone_number) > 40
       OR btrim(NEW.phone_number) !~ '^\\+?[0-9][0-9 ()-]*$'
       OR char_length(regexp_replace(NEW.phone_number, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN
      RAISE EXCEPTION 'Mobile number must contain 7 to 15 digits in a valid phone-number format.';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;