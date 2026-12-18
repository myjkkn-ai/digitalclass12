ALTER TABLE public.chatbot_conversations
  ADD COLUMN study_mode text NOT NULL DEFAULT 'normal';

ALTER TABLE public.chatbot_conversations
  ADD CONSTRAINT chatbot_conversations_study_mode_check
  CHECK (study_mode IN ('normal', 'awaiting_quiz_topic'));

COMMENT ON COLUMN public.chatbot_conversations.study_mode IS 'Conversation state used to restore normal chat or an in-progress quiz prompt.';