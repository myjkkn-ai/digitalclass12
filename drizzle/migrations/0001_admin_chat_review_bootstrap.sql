ALTER TABLE public.chatbot_settings
ADD COLUMN retention_days smallint NOT NULL DEFAULT 90;
ALTER TABLE public.chatbot_settings
ADD CONSTRAINT chatbot_settings_retention_range CHECK (retention_days BETWEEN 1 AND 3650);

CREATE TABLE public.admin_bootstrap_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  allowed_email text,
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_bootstrap_settings TO service_role;
ALTER TABLE public.admin_bootstrap_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.admin_bootstrap_settings (id) VALUES (1);

CREATE OR REPLACE FUNCTION public.try_assign_bootstrap_admin(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  account_email text;
  account_confirmed_at timestamptz;
  bootstrap_email text;
BEGIN
  SELECT email, email_confirmed_at INTO account_email, account_confirmed_at
  FROM auth.users WHERE id = _user_id;
  IF account_email IS NULL OR account_confirmed_at IS NULL THEN
    RETURN;
  END IF;

  SELECT allowed_email INTO bootstrap_email
  FROM public.admin_bootstrap_settings
  WHERE id = 1 AND claimed_at IS NULL;
  IF bootstrap_email IS NULL OR lower(trim(account_email)) <> lower(trim(bootstrap_email)) THEN
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    RETURN;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (_user_id, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE public.admin_bootstrap_settings
  SET claimed_at = now(), allowed_email = NULL
  WHERE id = 1 AND claimed_at IS NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.try_assign_bootstrap_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.try_assign_bootstrap_admin(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.handle_bootstrap_admin_auth_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  PERFORM public.try_assign_bootstrap_admin(NEW.id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_auth_user_bootstrap_admin
AFTER INSERT OR UPDATE OF email, email_confirmed_at ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_bootstrap_admin_auth_change();

CREATE OR REPLACE FUNCTION public.handle_bootstrap_email_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  matching_user_id uuid;
BEGIN
  IF NEW.allowed_email IS NULL OR NEW.claimed_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  SELECT id INTO matching_user_id
  FROM auth.users
  WHERE lower(trim(email)) = lower(trim(NEW.allowed_email))
    AND email_confirmed_at IS NOT NULL
  LIMIT 1;
  IF matching_user_id IS NOT NULL THEN
    PERFORM public.try_assign_bootstrap_admin(matching_user_id);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER on_admin_bootstrap_email_changed
AFTER UPDATE OF allowed_email ON public.admin_bootstrap_settings
FOR EACH ROW EXECUTE FUNCTION public.handle_bootstrap_email_change();

CREATE TABLE public.chatbot_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_key text NOT NULL UNIQUE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  title text NOT NULL DEFAULT 'New conversation',
  language text NOT NULL DEFAULT 'auto',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_activity_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX chatbot_conversations_activity_idx ON public.chatbot_conversations(last_activity_at DESC);
CREATE INDEX chatbot_conversations_user_activity_idx ON public.chatbot_conversations(user_id, last_activity_at DESC);
GRANT SELECT, DELETE ON public.chatbot_conversations TO authenticated;
GRANT ALL ON public.chatbot_conversations TO service_role;
ALTER TABLE public.chatbot_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can review and delete chatbot conversations"
ON public.chatbot_conversations FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete chatbot conversations"
ON public.chatbot_conversations FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE TABLE public.chatbot_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.chatbot_conversations(id) ON DELETE CASCADE,
  message_key text NOT NULL,
  position integer NOT NULL,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, message_key)
);
CREATE INDEX chatbot_messages_conversation_idx ON public.chatbot_messages(conversation_id, position);
GRANT SELECT, DELETE ON public.chatbot_messages TO authenticated;
GRANT ALL ON public.chatbot_messages TO service_role;
ALTER TABLE public.chatbot_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can review and delete chatbot messages"
ON public.chatbot_messages FOR SELECT TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Admins can delete chatbot messages"
ON public.chatbot_messages FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));