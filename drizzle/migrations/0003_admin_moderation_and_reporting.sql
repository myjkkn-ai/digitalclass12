ALTER TABLE public.chatbot_messages
ADD COLUMN is_answered boolean NOT NULL DEFAULT false;
CREATE INDEX chatbot_messages_unanswered_idx
ON public.chatbot_messages(created_at DESC)
WHERE role = 'user' AND is_answered = false;

ALTER TABLE public.feedback
ADD COLUMN conversation_id uuid REFERENCES public.chatbot_conversations(id) ON DELETE SET NULL,
ADD COLUMN message_id uuid REFERENCES public.chatbot_messages(id) ON DELETE SET NULL;
CREATE INDEX feedback_conversation_idx ON public.feedback(conversation_id, created_at DESC);
CREATE INDEX feedback_message_idx ON public.feedback(message_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

DROP POLICY "Admins can review and delete chatbot conversations" ON public.chatbot_conversations;
CREATE POLICY "Admins and moderators can review chatbot conversations"
ON public.chatbot_conversations FOR SELECT TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'))
);
DROP POLICY "Admins can review and delete chatbot messages" ON public.chatbot_messages;
CREATE POLICY "Admins and moderators can review chatbot messages"
ON public.chatbot_messages FOR SELECT TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'))
);
DROP POLICY "Students can submit feedback and admins can read all" ON public.feedback;
CREATE POLICY "Students and moderators can read permitted feedback"
ON public.feedback FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'))
);
DROP POLICY "Admins can manage feedback" ON public.feedback;
CREATE POLICY "Admins and moderators can manage feedback"
ON public.feedback FOR UPDATE TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'))
)
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'))
  OR (SELECT public.has_role((SELECT auth.uid()), 'moderator'))
);