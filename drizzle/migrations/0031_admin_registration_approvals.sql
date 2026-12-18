CREATE TABLE public.admin_registration_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  approved_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'registered')),
  registered_user_id uuid,
  registered_at timestamptz,
  CONSTRAINT admin_registration_approvals_email_normalized CHECK (email = lower(btrim(email)))
);

CREATE UNIQUE INDEX admin_registration_approvals_email_lower_idx
ON public.admin_registration_approvals (lower(email));

ALTER TABLE public.admin_registration_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_registration_approvals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.admin_registration_approvals TO authenticated;

CREATE POLICY "Admins can view registration approvals"
ON public.admin_registration_approvals
FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "Admins can add registration approvals"
ON public.admin_registration_approvals
FOR INSERT TO authenticated
WITH CHECK (
  approved_by = (SELECT auth.uid())
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

CREATE POLICY "Admins can revoke pending registration approvals"
ON public.admin_registration_approvals
FOR DELETE TO authenticated
USING (
  status = 'pending'
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

CREATE OR REPLACE FUNCTION public.handle_admin_registration_confirmation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  claimed_approval uuid;
BEGIN
  IF NEW.email IS NULL OR NEW.email_confirmed_at IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.email_confirmed_at IS NOT DISTINCT FROM OLD.email_confirmed_at
       AND lower(btrim(NEW.email)) IS NOT DISTINCT FROM lower(btrim(OLD.email)) THEN
      RETURN NEW;
    END IF;
  END IF;

  UPDATE public.admin_registration_approvals
  SET status = 'registered', registered_user_id = NEW.id, registered_at = now()
  WHERE email = lower(btrim(NEW.email)) AND status = 'pending'
  RETURNING id INTO claimed_approval;

  IF claimed_approval IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.handle_admin_registration_confirmation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER admin_registration_role_after_insert
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_admin_registration_confirmation();

CREATE TRIGGER admin_registration_role_after_update
AFTER UPDATE OF email_confirmed_at, email ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_admin_registration_confirmation();