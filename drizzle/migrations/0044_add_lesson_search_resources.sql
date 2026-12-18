ALTER TABLE public.study_materials
  ADD COLUMN pdf_resource_url text,
  ADD COLUMN youtube_video_url text,
  ADD COLUMN resource_search_mode text NOT NULL DEFAULT 'automatic';

ALTER TABLE public.study_materials
  ADD CONSTRAINT study_materials_resource_search_mode_valid
    CHECK (resource_search_mode IN ('automatic', 'manual')),
  ADD CONSTRAINT study_materials_pdf_resource_url_https
    CHECK (pdf_resource_url IS NULL OR pdf_resource_url ~ '^https://'),
  ADD CONSTRAINT study_materials_youtube_video_url_valid
    CHECK (youtube_video_url IS NULL OR youtube_video_url ~ '^https://(www\\.)?(youtube\\.com|youtu\\.be)/');