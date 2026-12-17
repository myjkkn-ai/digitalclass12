CREATE TABLE public.student_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_type text NOT NULL,
  title text NOT NULL,
  original_filename text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  file_size_bytes bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_documents_type_valid CHECK (document_type IN ('resume', 'certificate')),
  CONSTRAINT student_documents_title_valid CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  CONSTRAINT student_documents_filename_valid CHECK (char_length(original_filename) BETWEEN 1 AND 255),
  CONSTRAINT student_documents_mime_valid CHECK (mime_type IN ('application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png', 'image/webp')),
  CONSTRAINT student_documents_size_valid CHECK (file_size_bytes BETWEEN 1 AND 15728640)
);

CREATE INDEX student_documents_profile_created_idx ON public.student_documents (profile_id, created_at DESC);

ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.student_documents TO authenticated;

CREATE POLICY student_documents_select_owner_or_admin
ON public.student_documents FOR SELECT TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_documents_insert_owner_or_admin
ON public.student_documents FOR INSERT TO authenticated
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_documents_update_owner_or_admin
ON public.student_documents FOR UPDATE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
WITH CHECK (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_documents_delete_owner_or_admin
ON public.student_documents FOR DELETE TO authenticated
USING (profile_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY student_career_documents_read_owner_or_admin
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'student-career-documents'
  AND ((storage.foldername(name))[1] = (select auth.uid())::text OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
);

CREATE POLICY student_career_documents_insert_owner
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'student-career-documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY student_career_documents_update_owner_or_admin
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'student-career-documents'
  AND ((storage.foldername(name))[1] = (select auth.uid())::text OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
)
WITH CHECK (
  bucket_id = 'student-career-documents'
  AND ((storage.foldername(name))[1] = (select auth.uid())::text OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
);

CREATE POLICY student_career_documents_delete_owner_or_admin
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'student-career-documents'
  AND ((storage.foldername(name))[1] = (select auth.uid())::text OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
);