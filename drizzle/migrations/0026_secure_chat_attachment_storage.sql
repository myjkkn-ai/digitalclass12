CREATE POLICY "Students upload their own DigiLearn chat attachments"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'digilearn-chat-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Students view their own DigiLearn chat attachments"
  ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'digilearn-chat-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Students delete their own DigiLearn chat attachments"
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'digilearn-chat-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );