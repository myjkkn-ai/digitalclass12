DROP POLICY IF EXISTS "Admins can manage application settings" ON public.app_settings;
CREATE POLICY "Active admins can manage application settings"
ON public.app_settings FOR ALL TO authenticated
USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  AND public.is_current_user_active()
)
WITH CHECK (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  AND public.is_current_user_active()
);