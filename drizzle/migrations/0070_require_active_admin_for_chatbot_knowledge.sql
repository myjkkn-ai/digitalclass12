DROP POLICY IF EXISTS "Admins can manage chatbot knowledge" ON public.chatbot_knowledge;
CREATE POLICY "Admins can manage chatbot knowledge"
ON public.chatbot_knowledge
FOR ALL
TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
)
WITH CHECK (
  (SELECT public.is_current_user_active())
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);