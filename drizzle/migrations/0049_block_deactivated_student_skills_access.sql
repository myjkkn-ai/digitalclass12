CREATE OR REPLACE FUNCTION public.is_current_user_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users AS account
    WHERE account.id = (SELECT auth.uid())
      AND (account.banned_until IS NULL OR account.banned_until <= now())
  );
$function$;

REVOKE ALL ON FUNCTION public.is_current_user_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_active() TO authenticated, service_role;

DROP POLICY IF EXISTS student_skills_select_owner_or_admin ON public.student_skills;
CREATE POLICY student_skills_select_owner_or_admin
ON public.student_skills
FOR SELECT
TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (
    profile_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

DROP POLICY IF EXISTS student_skills_insert_owner_or_admin ON public.student_skills;
CREATE POLICY student_skills_insert_owner_or_admin
ON public.student_skills
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT public.is_current_user_active())
  AND (
    profile_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

DROP POLICY IF EXISTS student_skills_update_owner_or_admin ON public.student_skills;
CREATE POLICY student_skills_update_owner_or_admin
ON public.student_skills
FOR UPDATE
TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (
    profile_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
)
WITH CHECK (
  (SELECT public.is_current_user_active())
  AND (
    profile_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);

DROP POLICY IF EXISTS student_skills_delete_owner_or_admin ON public.student_skills;
CREATE POLICY student_skills_delete_owner_or_admin
ON public.student_skills
FOR DELETE
TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (
    profile_id = (SELECT auth.uid())
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
);