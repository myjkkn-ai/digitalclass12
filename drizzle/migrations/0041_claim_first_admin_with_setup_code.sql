CREATE OR REPLACE FUNCTION public.claim_first_admin_role(p_user_id uuid, p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  bootstrap_row public.admin_bootstrap_settings%ROWTYPE;
BEGIN
  IF p_user_id IS NULL OR p_email IS NULL OR lower(btrim(p_email)) <> p_email THEN
    RETURN false;
  END IF;

  SELECT * INTO bootstrap_row
  FROM public.admin_bootstrap_settings
  WHERE id = 1
  FOR UPDATE;

  IF NOT FOUND OR bootstrap_row.claimed_at IS NOT NULL OR bootstrap_row.allowed_email IS NOT NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin'::public.app_role) THEN
    RETURN false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = p_user_id
      AND lower(btrim(email)) = p_email
      AND email_confirmed_at IS NOT NULL
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'admin'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  UPDATE public.admin_bootstrap_settings
  SET claimed_at = now(), allowed_email = NULL
  WHERE id = 1 AND claimed_at IS NULL AND allowed_email IS NULL;

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_first_admin_role(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_first_admin_role(uuid, text) TO service_role;