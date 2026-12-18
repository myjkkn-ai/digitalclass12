ALTER TABLE public.chatbot_conversations
  ADD COLUMN client_conversation_key text,
  ADD COLUMN subject_key text NOT NULL DEFAULT 'general';

UPDATE public.chatbot_conversations
SET client_conversation_key = conversation_key
WHERE client_conversation_key IS NULL;

ALTER TABLE public.chatbot_messages
  ADD COLUMN metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE UNIQUE INDEX chatbot_conversations_owner_client_key_uidx
  ON public.chatbot_conversations (user_id, client_conversation_key)
  WHERE user_id IS NOT NULL AND client_conversation_key IS NOT NULL;

CREATE UNIQUE INDEX chatbot_conversations_anonymous_client_key_uidx
  ON public.chatbot_conversations (client_conversation_key)
  WHERE user_id IS NULL AND client_conversation_key IS NOT NULL;

CREATE POLICY "Students can read their own chatbot conversations"
  ON public.chatbot_conversations
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Students can delete their own chatbot conversations"
  ON public.chatbot_conversations
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Students can read their own chatbot messages"
  ON public.chatbot_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.chatbot_conversations AS conversation
      WHERE conversation.id = chatbot_messages.conversation_id
        AND conversation.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Students can delete their own chatbot messages"
  ON public.chatbot_messages
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.chatbot_conversations AS conversation
      WHERE conversation.id = chatbot_messages.conversation_id
        AND conversation.user_id = (SELECT auth.uid())
    )
  );

COMMENT ON COLUMN public.chatbot_conversations.client_conversation_key IS 'Client-side thread id, accessible only to the conversation owner or authorized administrators.';
COMMENT ON COLUMN public.chatbot_conversations.subject_key IS 'Student-selected assistant subject for restoring the conversation.';
COMMENT ON COLUMN public.chatbot_messages.metadata IS 'Structured chat details such as quiz state and attachment metadata; never store file content here.';