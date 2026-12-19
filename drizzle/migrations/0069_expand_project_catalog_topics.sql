ALTER TABLE public.project_catalog_entries DROP CONSTRAINT project_catalog_entries_category_check;
ALTER TABLE public.project_catalog_entries
  ADD CONSTRAINT project_catalog_entries_category_check
  CHECK (category IN (
    'Artificial Intelligence', 'Machine Learning', 'Data Analytics', 'Web Development',
    'Cybersecurity', 'Cloud Computing', 'Internet of Things', 'Mobile Application Development',
    'Healthcare Technology', 'Education Technology', 'Agriculture Technology', 'Smart City Solutions',
    'Computer Science', 'Full Stack Development'
  ));