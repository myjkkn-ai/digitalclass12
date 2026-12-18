ALTER TABLE public.admin_registration_approvals
  DROP CONSTRAINT admin_registration_approvals_status_check;

ALTER TABLE public.admin_registration_approvals
  ADD CONSTRAINT admin_registration_approvals_status_check
  CHECK (status IN ('pending', 'invited', 'registered'));

ALTER TABLE public.admin_registration_approvals
  ADD COLUMN invited_at timestamptz,
  ADD COLUMN invited_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX admin_registration_approvals_invited_by_idx
  ON public.admin_registration_approvals (invited_by);

DROP POLICY "Admins can revoke pending registration approvals"
  ON public.admin_registration_approvals;

CREATE POLICY "Admins can revoke unused registration invitations"
  ON public.admin_registration_approvals
  FOR DELETE TO authenticated
  USING (status IN ('pending', 'invited') AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.handle_admin_registration_confirmation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
BEGIN
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_invited_admin_registration(
  p_user_id uuid,
  p_email text,
  p_full_name text,
  p_phone_number text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  claimed_approval uuid;
  normalized_email text := lower(btrim(coalesce(p_email, '')));
  normalized_name text := btrim(coalesce(p_full_name, ''));
  normalized_phone text := btrim(coalesce(p_phone_number, ''));
BEGIN
  IF p_user_id IS NULL
     OR normalized_email = ''
     OR normalized_name !~ '^.{2,100}$'
     OR normalized_phone !~ '^\+?[0-9][0-9 ()-]*$'
     OR char_length(regexp_replace(normalized_phone, '[^0-9]', '', 'g')) NOT BETWEEN 7 AND 15 THEN
    RETURN false;
  END IF;

  SELECT id INTO claimed_approval
  FROM public.admin_registration_approvals
  WHERE email = normalized_email
    AND status = 'invited'
    AND invited_at IS NOT NULL
  FOR UPDATE;

  IF claimed_approval IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = p_user_id
      AND lower(btrim(email)) = normalized_email
      AND email_confirmed_at IS NOT NULL
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.profiles (id, display_name, phone_number)
  VALUES (p_user_id, normalized_name, normalized_phone)
  ON CONFLICT (id) DO UPDATE
  SET display_name = EXCLUDED.display_name,
      phone_number = EXCLUDED.phone_number,
      updated_at = now();

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'admin'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE public.admin_registration_approvals
  SET status = 'registered',
      registered_user_id = p_user_id,
      registered_at = now()
  WHERE id = claimed_approval
    AND status = 'invited';

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_invited_admin_registration(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_invited_admin_registration(uuid, text, text, text) TO service_role;