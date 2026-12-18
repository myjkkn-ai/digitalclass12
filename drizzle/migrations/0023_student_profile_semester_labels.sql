ALTER TABLE public.profiles
  ADD COLUMN current_semester_label text;

UPDATE public.profiles
SET current_semester_label = CASE current_semester
  WHEN 1 THEN 'I'
  WHEN 2 THEN 'II'
  WHEN 3 THEN 'III'
  WHEN 4 THEN 'IV'
  WHEN 5 THEN 'V'
  WHEN 6 THEN 'VI'
  WHEN 7 THEN 'VII'
  WHEN 8 THEN 'VIII'
  WHEN 9 THEN 'IX'
  WHEN 10 THEN 'X'
  ELSE NULL
END
WHERE current_semester BETWEEN 1 AND 10;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_current_semester_label_check
  CHECK (current_semester_label IS NULL OR current_semester_label IN ('I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'Completed'));

COMMENT ON COLUMN public.profiles.current_semester_label IS 'Student academic semester label: Roman numeral I through X or Completed.';
COMMENT ON COLUMN public.profiles.current_academic_year IS 'DEPRECATED: no longer collected in the student profile.';
COMMENT ON COLUMN public.profiles.current_semester IS 'DEPRECATED: replaced by current_semester_label.';
COMMENT ON COLUMN public.profiles.gpa_scale IS 'DEPRECATED: student profile now stores CGPA without a scale field.';
COMMENT ON COLUMN public.profiles.percentage IS 'DEPRECATED: student profile now keeps only CGPA.';
COMMENT ON COLUMN public.profiles.backlogs IS 'DEPRECATED: no longer collected in the student profile.';