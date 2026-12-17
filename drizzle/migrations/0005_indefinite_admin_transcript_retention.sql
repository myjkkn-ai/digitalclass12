ALTER TABLE public.chatbot_settings
ADD COLUMN retain_until_deleted boolean NOT NULL DEFAULT true;