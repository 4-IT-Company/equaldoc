-- =============================================================================
-- EqualDoc base schema: 8 tables + private Storage bucket `equadoc-slides`.
-- Run BEFORE 20261212_000001_rls_and_publish_gate.sql, which adds the policies.
-- RLS is enabled here with no policies, so nothing is readable in between.
-- Privacy rule (ADR-005): no disability or medical status is stored anywhere.
-- =============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_code text NOT NULL,
  course_name text NOT NULL,
  department text NOT NULL DEFAULT 'STEM',
  workspace_mode text NOT NULL DEFAULT 'classroom_official'
    CHECK (workspace_mode IN ('classroom_official', 'private_accommodation')),
  created_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  invite_code_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.course_members (
  course_id uuid NOT NULL REFERENCES public.courses (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'student'
    CHECK (role IN ('lecturer', 'assistant', 'volunteer', 'student')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses (id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  week_label text NOT NULL DEFAULT 'Week 1',
  title text NOT NULL,
  file_name text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('pptx', 'pdf')),
  source_rights_attestation text NOT NULL
    CHECK (source_rights_attestation IN ('author_authorized', 'private_accommodation', 'synthetic_open')),
  storage_path text,
  slide_or_page_count integer NOT NULL DEFAULT 1,
  readiness_score real NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'reviewing'
    CHECK (status IN ('analyzing', 'reviewing', 'published')),
  slides_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents (id) ON DELETE CASCADE,
  page_number integer NOT NULL,
  issue_type text NOT NULL
    CHECK (issue_type IN ('missing_alt', 'formula_omml', 'formula_bitmap', 'missing_title', 'image_only_slide', 'chart_image')),
  wcag_ref text NOT NULL,
  region_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'verified', 'flagged_by_student')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fixes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id uuid NOT NULL UNIQUE REFERENCES public.issues (id) ON DELETE CASCADE,
  fix_format text NOT NULL
    CHECK (fix_format IN ('mathml_tex', 'alt_text', 'heading_text', 'semantic_table_html')),
  extraction_origin text NOT NULL
    CHECK (extraction_origin IN ('deterministic_omml', 'vision_llm_draft', 'heuristic_candidate', 'manual_author')),
  draft_latex_or_text text NOT NULL DEFAULT '',
  validated_mathml_or_html text NOT NULL DEFAULT '',
  temml_compile_passed boolean NOT NULL DEFAULT false,
  verified_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.accessible_outputs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL REFERENCES public.documents (id) ON DELETE CASCADE,
  version_number integer NOT NULL,
  html_bundle_path text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.reader_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  output_id uuid REFERENCES public.accessible_outputs (id) ON DELETE SET NULL,
  issue_id uuid NOT NULL REFERENCES public.issues (id) ON DELETE CASCADE,
  reported_by uuid REFERENCES public.users (id) ON DELETE SET NULL,
  category text NOT NULL
    CHECK (category IN ('unclear_alt', 'math_readout_issue', 'broken_order')),
  note text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (lower(email));
CREATE INDEX IF NOT EXISTS idx_courses_created_by ON public.courses (created_by);
CREATE INDEX IF NOT EXISTS idx_course_members_user ON public.course_members (user_id);
CREATE INDEX IF NOT EXISTS idx_documents_course ON public.documents (course_id);
CREATE INDEX IF NOT EXISTS idx_documents_uploaded_by ON public.documents (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_issues_document ON public.issues (document_id, page_number);
CREATE INDEX IF NOT EXISTS idx_fixes_verified_by ON public.fixes (verified_by);
CREATE INDEX IF NOT EXISTS idx_reader_reports_issue ON public.reader_reports (issue_id);
CREATE INDEX IF NOT EXISTS idx_reader_reports_output ON public.reader_reports (output_id);
CREATE INDEX IF NOT EXISTS idx_reader_reports_reported_by ON public.reader_reports (reported_by);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fixes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accessible_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reader_reports ENABLE ROW LEVEL SECURITY;

-- Signed-out visitors get no table access; signed-in users are limited by RLS.
REVOKE ALL ON
  public.users, public.courses, public.course_members, public.documents,
  public.issues, public.fixes, public.accessible_outputs, public.reader_reports
  FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.users, public.courses, public.course_members, public.documents,
  public.issues, public.fixes, public.accessible_outputs, public.reader_reports
  TO authenticated, service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('equadoc-slides', 'equadoc-slides', false, 52428800)
ON CONFLICT (id) DO UPDATE
  SET public = false, file_size_limit = EXCLUDED.file_size_limit;

COMMIT;
