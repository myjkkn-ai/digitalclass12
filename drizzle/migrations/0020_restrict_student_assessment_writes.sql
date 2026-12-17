REVOKE ALL PRIVILEGES ON TABLE public.student_skill_assessments FROM anon, authenticated;
GRANT SELECT ON TABLE public.student_skill_assessments TO authenticated;