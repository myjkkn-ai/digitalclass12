DROP POLICY IF EXISTS "Anyone can read the public college directory" ON public.college_directory;
CREATE POLICY "Signed-in users can read the college directory" ON public.college_directory
FOR SELECT TO authenticated
USING (auth.uid() IS NOT NULL);