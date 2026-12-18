DROP POLICY "Users can read published resources and admins can read all file" ON storage.objects;

CREATE POLICY "Admins can read all learning resources"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'admin-learning-resources'::text
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::app_role))
);