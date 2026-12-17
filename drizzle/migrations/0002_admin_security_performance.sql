CREATE POLICY "Service role can manage initial admin bootstrap settings"
ON public.admin_bootstrap_settings FOR ALL TO service_role
USING (true)
WITH CHECK (true);

REVOKE EXECUTE ON FUNCTION public.handle_bootstrap_admin_auth_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_bootstrap_email_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user_profile() FROM PUBLIC, anon, authenticated;

CREATE INDEX chatbot_conversations_subject_id_idx ON public.chatbot_conversations(subject_id);
ALTER TABLE public.chatbot_usage_events
ADD COLUMN subject_key text NOT NULL DEFAULT 'general';
CREATE INDEX chatbot_usage_subject_key_time_idx ON public.chatbot_usage_events(subject_key, occurred_at DESC);