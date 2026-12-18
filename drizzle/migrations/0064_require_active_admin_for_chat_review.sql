DROP POLICY IF EXISTS "Admins and moderators can review chatbot conversations" ON public.chatbot_conversations;
CREATE POLICY "Admins and moderators can review chatbot conversations"
ON public.chatbot_conversations FOR SELECT TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'::public.app_role))
  )
);

DROP POLICY IF EXISTS "Admins can delete chatbot conversations" ON public.chatbot_conversations;
CREATE POLICY "Admins can delete chatbot conversations"
ON public.chatbot_conversations FOR DELETE TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

DROP POLICY IF EXISTS "Admins and moderators can review chatbot messages" ON public.chatbot_messages;
CREATE POLICY "Admins and moderators can review chatbot messages"
ON public.chatbot_messages FOR SELECT TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (
    (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'::public.app_role))
  )
);

DROP POLICY IF EXISTS "Admins can delete chatbot messages" ON public.chatbot_messages;
CREATE POLICY "Admins can delete chatbot messages"
ON public.chatbot_messages FOR DELETE TO authenticated
USING (
  (SELECT public.is_current_user_active())
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);