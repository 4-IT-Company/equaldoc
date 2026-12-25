-- =============================================================================
-- Equadoc Plan 2 Migration: Full Supabase RLS, Private Room Isolation,
-- Storage Bucket Policies (`equadoc-slides`), Safe RPCs & DB Publish Gate
-- =============================================================================
-- Safe & idempotent to run in Supabase Dashboard -> SQL Editor or Supabase CLI.
-- Preserves existing `/rpc/is_course_member(target_course_id uuid)` signature.

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Helper Functions (SECURITY DEFINER to avoid 42P17 RLS recursion)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.try_parse_course_uuid_from_path(object_name text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  first_segment text;
BEGIN
  first_segment := split_part(COALESCE(object_name, ''), '/', 1);
  IF first_segment ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN first_segment::uuid;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_jwt_global_role()
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  claims jsonb;
  raw_role text;
  user_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  claims := COALESCE(auth.jwt(), '{}'::jsonb);
  raw_role := COALESCE(
    NULLIF(TRIM(claims -> 'app_metadata' ->> 'role'), ''),
    NULLIF(TRIM(claims -> 'user_metadata' ->> 'role'), '')
  );

  IF raw_role IN ('lecturer', 'assistant', 'volunteer', 'student') THEN
    RETURN raw_role;
  END IF;

  user_email := LOWER(TRIM(COALESCE(claims ->> 'email', '')));
  IF user_email = 'naufal.lecturer@equaldoc.example' THEN
    RETURN 'lecturer';
  ELSIF user_email = 'evan.ta@equaldoc.example' THEN
    RETURN 'assistant';
  ELSIF user_email = 'rayhan.uld@equaldoc.example' THEN
    RETURN 'volunteer';
  ELSIF user_email = 'rayka.student@equaldoc.example' THEN
    RETURN 'student';
  END IF;

  RETURN 'student';
END;
$$;

CREATE OR REPLACE FUNCTION public.is_course_member(target_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND target_course_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.course_members cm
      WHERE cm.course_id = target_course_id
        AND cm.user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.get_course_role(target_course_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT cm.role
  FROM public.course_members cm
  WHERE cm.course_id = target_course_id
    AND cm.user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_course_workspace_mode(target_course_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT c.workspace_mode
  FROM public.courses c
  WHERE c.id = target_course_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_course_creator_self(target_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND target_course_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.courses c
      WHERE c.id = target_course_id
        AND c.created_by = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.shares_course_with(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND target_user_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.course_members cm1
      JOIN public.course_members cm2 ON cm1.course_id = cm2.course_id
      WHERE cm1.user_id = auth.uid()
        AND cm2.user_id = target_user_id
    );
$$;

-- Aligned 1:1 with rbac.ts `canManageCourseMembers`:
-- Lecturer always; Volunteer/Student ONLY when creator of a Private Study room.
-- Never trusts `courses.created_by` in `classroom_official`.
CREATE OR REPLACE FUNCTION public.can_manage_course_in_db(target_course_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_mode text;
  v_creator uuid;
BEGIN
  IF auth.uid() IS NULL OR target_course_id IS NULL THEN
    RETURN false;
  END IF;

  v_role := public.get_course_role(target_course_id);
  IF v_role = 'lecturer' THEN
    RETURN true;
  END IF;

  IF v_role IN ('volunteer', 'student') THEN
    SELECT c.workspace_mode, c.created_by
      INTO v_mode, v_creator
    FROM public.courses c
    WHERE c.id = target_course_id;

    IF v_mode = 'private_accommodation' AND v_creator = auth.uid() THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- Aligned 1:1 with rbac.ts `canUploadDocument`:
-- Lecturer & Assistant in any enrolled course; Volunteer & Student in Private Study.
CREATE OR REPLACE FUNCTION public.can_upload_to_course(target_course_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_mode text;
BEGIN
  IF auth.uid() IS NULL OR target_course_id IS NULL THEN
    RETURN false;
  END IF;

  v_role := public.get_course_role(target_course_id);
  IF v_role IN ('lecturer', 'assistant') THEN
    RETURN true;
  END IF;

  IF v_role IN ('volunteer', 'student') THEN
    v_mode := public.get_course_workspace_mode(target_course_id);
    RETURN v_mode = 'private_accommodation';
  END IF;

  RETURN false;
END;
$$;

-- Aligned 1:1 with rbac.ts `canReviewAndEdit` / `canResolveFlags`
CREATE OR REPLACE FUNCTION public.can_review_in_course(target_course_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.get_course_role(target_course_id) IN ('lecturer', 'assistant', 'volunteer');
$$;

-- Aligned 1:1 with rbac.ts `canPublishDocument`
CREATE OR REPLACE FUNCTION public.can_publish_to_course(target_course_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
  v_mode text;
BEGIN
  IF auth.uid() IS NULL OR target_course_id IS NULL THEN
    RETURN false;
  END IF;

  v_role := public.get_course_role(target_course_id);
  IF v_role IN ('lecturer', 'assistant') THEN
    RETURN true;
  END IF;

  IF v_role = 'volunteer' THEN
    v_mode := public.get_course_workspace_mode(target_course_id);
    RETURN v_mode = 'private_accommodation';
  END IF;

  RETURN false;
END;
$$;

-- Document & Issue parent lookup helpers (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.is_document_course_member(target_doc_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = target_doc_id
      AND public.is_course_member(d.course_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_upload_for_document(target_doc_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = target_doc_id
      AND public.can_upload_to_course(d.course_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_review_for_document(target_doc_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = target_doc_id
      AND public.can_review_in_course(d.course_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_publish_for_document(target_doc_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.documents d
    WHERE d.id = target_doc_id
      AND public.can_publish_to_course(d.course_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_course_role_for_document(target_doc_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.get_course_role(d.course_id)
  FROM public.documents d
  WHERE d.id = target_doc_id
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_issue_course_member(target_issue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.issues i
    JOIN public.documents d ON d.id = i.document_id
    WHERE i.id = target_issue_id
      AND public.is_course_member(d.course_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_upload_for_issue(target_issue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.issues i
    JOIN public.documents d ON d.id = i.document_id
    WHERE i.id = target_issue_id
      AND public.can_upload_to_course(d.course_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_review_for_issue(target_issue_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.issues i
    JOIN public.documents d ON d.id = i.document_id
    WHERE i.id = target_issue_id
      AND public.can_review_in_course(d.course_id)
  );
$$;

-- Academic Integrity Gate (SSOT ADR-004):
-- True if ANY formula_omml / formula_bitmap issue in the document is unverified,
-- failed Temml compilation, or lacks valid `<math` output.
CREATE OR REPLACE FUNCTION public.has_unverified_blocking_formulas(target_doc_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.issues i
    LEFT JOIN public.fixes f ON f.issue_id = i.id
    WHERE i.document_id = target_doc_id
      AND i.issue_type IN ('formula_omml', 'formula_bitmap')
      AND (
        i.status <> 'verified'
        OR COALESCE(f.temml_compile_passed, false) = false
        OR COALESCE(f.validated_mathml_or_html, '') NOT LIKE '%<math%'
      )
  );
$$;

-- Storage helpers for bucket `equadoc-slides` (`<course_uuid>/<doc_uuid>/...`)
CREATE OR REPLACE FUNCTION public.is_storage_path_course_member(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  cid uuid;
BEGIN
  cid := public.try_parse_course_uuid_from_path(object_name);
  IF cid IS NULL THEN
    RETURN false;
  END IF;
  RETURN public.is_course_member(cid);
END;
$$;

CREATE OR REPLACE FUNCTION public.can_write_storage_path(object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  cid uuid;
BEGIN
  cid := public.try_parse_course_uuid_from_path(object_name);
  IF cid IS NULL THEN
    RETURN false;
  END IF;
  RETURN public.can_upload_to_course(cid) OR public.can_publish_to_course(cid);
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Integrity Triggers (Workspace Mode Guard + Postgres Publish Gate)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_course_workspace_mode_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.workspace_mode IS DISTINCT FROM OLD.workspace_mode
     AND public.get_course_role(OLD.id) IS DISTINCT FROM 'lecturer' THEN
    RAISE EXCEPTION 'Only Course Lecturers can change workspace access mode.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_courses_workspace_mode_guard ON public.courses;
CREATE TRIGGER trg_courses_workspace_mode_guard
  BEFORE UPDATE ON public.courses
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_course_workspace_mode_guard();

CREATE OR REPLACE FUNCTION public.enforce_document_publish_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.status = 'published'
     AND OLD.status IS DISTINCT FROM 'published' THEN
    IF NOT public.can_publish_to_course(NEW.course_id) THEN
      RAISE EXCEPTION 'Publish denied: caller lacks publish permission in this workspace.'
        USING ERRCODE = '42501';
    END IF;
    IF public.has_unverified_blocking_formulas(NEW.id) THEN
      RAISE EXCEPTION 'Publish locked: every mathematical equation must pass Temml validation and be verified before publishing.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_documents_publish_gate ON public.documents;
CREATE TRIGGER trg_documents_publish_gate
  BEFORE UPDATE OF status ON public.documents
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_document_publish_gate();

CREATE OR REPLACE FUNCTION public.enforce_accessible_output_publish_gate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    IF NOT public.can_publish_for_document(NEW.document_id) THEN
      RAISE EXCEPTION 'Publish denied: caller lacks publish permission for this document.'
        USING ERRCODE = '42501';
    END IF;
    IF COALESCE(NEW.html_bundle_path, '') <> ''
       AND public.has_unverified_blocking_formulas(NEW.document_id) THEN
      RAISE EXCEPTION 'Publish locked: blocking equations remain unverified in database.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_accessible_outputs_publish_gate ON public.accessible_outputs;
CREATE TRIGGER trg_accessible_outputs_publish_gate
  BEFORE INSERT ON public.accessible_outputs
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_accessible_output_publish_gate();

-- -----------------------------------------------------------------------------
-- 3. Transactional SECURITY DEFINER RPCs
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.join_course_by_invite_code(
  p_invite_code text,
  p_preferred_role text DEFAULT 'student'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_clean_code text;
  v_course record;
  v_existing_role text;
  v_global_role text;
  v_assigned_role text;
  v_email text;
  v_full_name text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to join a course.'
      USING ERRCODE = '42501';
  END IF;

  v_clean_code := UPPER(TRIM(COALESCE(p_invite_code, '')));
  IF v_clean_code = '' THEN
    RAISE EXCEPTION 'Invite code is required.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT c.id, c.course_code, c.course_name, c.workspace_mode
    INTO v_course
  FROM public.courses c
  WHERE UPPER(TRIM(c.invite_code_hash)) = v_clean_code
  ORDER BY c.created_at DESC
  LIMIT 1;

  IF v_course.id IS NULL THEN
    RAISE EXCEPTION 'No course matches invite code %.', v_clean_code
      USING ERRCODE = 'P0002';
  END IF;

  v_email := LOWER(TRIM(COALESCE(auth.jwt() ->> 'email', 'member@equaldoc.example')));
  v_full_name := COALESCE(
    NULLIF(TRIM(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
    split_part(v_email, '@', 1),
    'Campus Member'
  );

  INSERT INTO public.users (id, email, full_name)
  VALUES (v_uid, v_email, v_full_name)
  ON CONFLICT (id) DO NOTHING;

  SELECT cm.role
    INTO v_existing_role
  FROM public.course_members cm
  WHERE cm.course_id = v_course.id
    AND cm.user_id = v_uid;

  IF v_existing_role IS NOT NULL THEN
    v_assigned_role := v_existing_role;
  ELSE
    v_global_role := public.get_jwt_global_role();
    -- Prevent privilege escalation via invite code: never self-grant lecturer/assistant
    IF v_course.workspace_mode = 'private_accommodation'
       AND (p_preferred_role = 'volunteer' OR v_global_role = 'volunteer') THEN
      v_assigned_role := 'volunteer';
    ELSIF v_global_role = 'volunteer' AND p_preferred_role = 'volunteer' THEN
      v_assigned_role := 'volunteer';
    ELSE
      v_assigned_role := 'student';
    END IF;

    INSERT INTO public.course_members (course_id, user_id, role)
    VALUES (v_course.id, v_uid, v_assigned_role)
    ON CONFLICT (course_id, user_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'course_id', v_course.id,
    'course_code', v_course.course_code,
    'course_name', v_course.course_name,
    'workspace_mode', v_course.workspace_mode,
    'role', v_assigned_role
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_reader_flag(
  p_issue_id uuid,
  p_category text,
  p_note text,
  p_output_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_issue record;
  v_doc record;
  v_output_id uuid;
  v_report_id uuid;
  v_reporter_name text;
  v_clean_note text;
  v_category_label text;
  v_flag_banner text;
  v_next_meta jsonb;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a flag.'
      USING ERRCODE = '42501';
  END IF;

  IF p_category NOT IN ('unclear_alt', 'math_readout_issue', 'broken_order') THEN
    RAISE EXCEPTION 'Invalid reader flag category.'
      USING ERRCODE = '22023';
  END IF;

  v_clean_note := TRIM(COALESCE(p_note, ''));
  IF char_length(v_clean_note) < 3 THEN
    RAISE EXCEPTION 'Please enter a descriptive flag note.'
      USING ERRCODE = '22023';
  END IF;

  SELECT i.id, i.document_id, i.region_meta
    INTO v_issue
  FROM public.issues i
  WHERE i.id = p_issue_id;

  IF v_issue.id IS NULL THEN
    RAISE EXCEPTION 'Issue not found.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT d.id, d.course_id
    INTO v_doc
  FROM public.documents d
  WHERE d.id = v_issue.document_id;

  IF v_doc.id IS NULL OR NOT public.is_course_member(v_doc.course_id) THEN
    RAISE EXCEPTION 'Only enrolled course members can submit flags.'
      USING ERRCODE = '42501';
  END IF;

  -- Link to an existing published output if present without creating a dummy v1 row
  IF p_output_id IS NOT NULL THEN
    SELECT ao.id INTO v_output_id
    FROM public.accessible_outputs ao
    WHERE ao.id = p_output_id
      AND ao.document_id = v_doc.id
    LIMIT 1;
  END IF;

  IF v_output_id IS NULL THEN
    SELECT ao.id INTO v_output_id
    FROM public.accessible_outputs ao
    WHERE ao.document_id = v_doc.id
      AND COALESCE(ao.html_bundle_path, '') <> ''
    ORDER BY ao.version_number DESC, ao.published_at DESC
    LIMIT 1;
  END IF;

  SELECT NULLIF(TRIM(u.full_name), '') INTO v_reporter_name
  FROM public.users u
  WHERE u.id = v_uid;

  v_reporter_name := COALESCE(
    v_reporter_name,
    NULLIF(TRIM(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''),
    'Student Reader'
  );

  v_category_label := CASE p_category
    WHEN 'math_readout_issue' THEN 'Math Readout Issue'
    WHEN 'unclear_alt' THEN 'Unclear Alt-Text'
    ELSE 'Broken Reading Order'
  END;
  v_flag_banner := format('Student flag (%s • %s): %s', v_reporter_name, v_category_label, v_clean_note);

  v_report_id := gen_random_uuid();
  INSERT INTO public.reader_reports (
    id,
    output_id,
    issue_id,
    reported_by,
    category,
    note,
    status
  )
  VALUES (
    v_report_id,
    v_output_id,
    p_issue_id,
    v_uid,
    p_category,
    v_clean_note,
    'open'
  );

  v_next_meta := jsonb_set(
    COALESCE(v_issue.region_meta, '{}'::jsonb),
    '{flag_note}',
    to_jsonb(v_flag_banner),
    true
  );

  UPDATE public.issues
  SET status = 'flagged_by_student',
      region_meta = v_next_meta
  WHERE id = p_issue_id;

  UPDATE public.documents
  SET updated_at = NOW()
  WHERE id = v_doc.id;

  RETURN jsonb_build_object(
    'report_id', v_report_id,
    'issue_id', p_issue_id,
    'document_id', v_doc.id,
    'course_id', v_doc.course_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.add_course_member_by_email(
  p_course_id uuid,
  p_email text,
  p_role text DEFAULT 'student'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid;
  v_caller_role text;
  v_target_user_id uuid;
  v_clean_email text;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.can_manage_course_in_db(p_course_id) THEN
    RAISE EXCEPTION 'Only Course Lecturers (or Private Study creators) can add members.'
      USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('lecturer', 'assistant', 'volunteer', 'student') THEN
    RAISE EXCEPTION 'Invalid course role.'
      USING ERRCODE = '22023';
  END IF;

  v_caller_role := public.get_course_role(p_course_id);
  IF v_caller_role IS DISTINCT FROM 'lecturer'
     AND p_role IN ('lecturer', 'assistant') THEN
    RAISE EXCEPTION 'Private Study creators can only invite Peer Volunteers or Student Readers.'
      USING ERRCODE = '42501';
  END IF;

  v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
  SELECT u.id INTO v_target_user_id
  FROM public.users u
  WHERE LOWER(TRIM(u.email)) = v_clean_email
  LIMIT 1;

  IF v_target_user_id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  INSERT INTO public.course_members (course_id, user_id, role)
  VALUES (p_course_id, v_target_user_id, p_role)
  ON CONFLICT (course_id, user_id)
  DO UPDATE SET role = EXCLUDED.role;

  RETURN jsonb_build_object(
    'found', true,
    'user_id', v_target_user_id,
    'course_id', p_course_id,
    'role', p_role
  );
END;
$$;

-- Restrict helper & RPC execution to authenticated users (not anon)
REVOKE ALL ON FUNCTION public.get_jwt_global_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_course_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_course_role(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_course_workspace_mode(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_course_creator_self(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.shares_course_with(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_manage_course_in_db(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_upload_to_course(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_review_in_course(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_publish_to_course(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_document_course_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_upload_for_document(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_review_for_document(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_publish_for_document(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_course_role_for_document(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_issue_course_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_upload_for_issue(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_review_for_issue(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_unverified_blocking_formulas(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_storage_path_course_member(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_write_storage_path(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_course_by_invite_code(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_reader_flag(uuid, text, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_course_member_by_email(uuid, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_course_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_role(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_course_with(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_unverified_blocking_formulas(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_course_by_invite_code(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_reader_flag(uuid, text, text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_course_member_by_email(uuid, text, text) TO authenticated;

-- Trigger functions still fire without EXECUTE, so nobody needs to call them directly.
REVOKE ALL ON FUNCTION public.enforce_course_workspace_mode_guard() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_document_publish_gate() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_accessible_output_publish_gate() FROM PUBLIC, anon, authenticated;

-- RLS policies run these helpers as the caller, so `authenticated` needs EXECUTE.
-- Stated explicitly: new Supabase projects may not grant it by default.
GRANT EXECUTE ON FUNCTION public.get_jwt_global_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_workspace_mode(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_course_creator_self(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_course_in_db(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_upload_to_course(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_review_in_course(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_publish_to_course(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_document_course_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_upload_for_document(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_review_for_document(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_publish_for_document(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_course_role_for_document(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_issue_course_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_upload_for_issue(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_review_for_issue(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_storage_path_course_member(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_storage_path(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. Clean Out Legacy Permissive Policies & Enable RLS on All 8 Public Tables
-- -----------------------------------------------------------------------------

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'users',
        'courses',
        'course_members',
        'documents',
        'issues',
        'fixes',
        'accessible_outputs',
        'reader_reports'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END;
$$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fixes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accessible_outputs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reader_reports ENABLE ROW LEVEL SECURITY;

-- Table 1: users
CREATE POLICY "equadoc_users_select_self_or_comember"
  ON public.users FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.shares_course_with(id));

CREATE POLICY "equadoc_users_insert_self"
  ON public.users FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY "equadoc_users_update_self"
  ON public.users FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Table 2: courses
CREATE POLICY "equadoc_courses_select_member_or_creator"
  ON public.courses FOR SELECT TO authenticated
  USING (public.is_course_member(id) OR created_by = auth.uid());

CREATE POLICY "equadoc_courses_insert_creator_with_mode_guard"
  ON public.courses FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (
      workspace_mode = 'private_accommodation'
      OR public.get_jwt_global_role() IN ('lecturer', 'assistant')
    )
  );

CREATE POLICY "equadoc_courses_update_managers"
  ON public.courses FOR UPDATE TO authenticated
  USING (public.can_manage_course_in_db(id))
  WITH CHECK (public.can_manage_course_in_db(id));

CREATE POLICY "equadoc_courses_delete_owner_or_lecturer"
  ON public.courses FOR DELETE TO authenticated
  USING (
    public.get_course_role(id) = 'lecturer'
    OR (
      workspace_mode = 'private_accommodation'
      AND created_by = auth.uid()
    )
  );

-- Table 3: course_members
CREATE POLICY "equadoc_course_members_select_members"
  ON public.course_members FOR SELECT TO authenticated
  USING (public.is_course_member(course_id));

CREATE POLICY "equadoc_course_members_insert_owner_or_manager"
  ON public.course_members FOR INSERT TO authenticated
  WITH CHECK (
    (
      user_id = auth.uid()
      AND public.is_course_creator_self(course_id)
      AND (
        role = 'lecturer'
        OR public.get_course_workspace_mode(course_id) = 'private_accommodation'
      )
    )
    OR (
      public.can_manage_course_in_db(course_id)
      AND (
        public.get_course_role(course_id) = 'lecturer'
        OR role IN ('volunteer', 'student')
      )
    )
  );

CREATE POLICY "equadoc_course_members_update_managers"
  ON public.course_members FOR UPDATE TO authenticated
  USING (public.can_manage_course_in_db(course_id))
  WITH CHECK (
    public.can_manage_course_in_db(course_id)
    AND (
      public.get_course_role(course_id) = 'lecturer'
      OR role IN ('volunteer', 'student')
    )
  );

CREATE POLICY "equadoc_course_members_delete_manager_or_self"
  ON public.course_members FOR DELETE TO authenticated
  USING (
    public.can_manage_course_in_db(course_id)
    OR user_id = auth.uid()
  );

-- Table 4: documents
CREATE POLICY "equadoc_documents_select_members"
  ON public.documents FOR SELECT TO authenticated
  USING (public.is_course_member(course_id));

CREATE POLICY "equadoc_documents_insert_uploaders"
  ON public.documents FOR INSERT TO authenticated
  WITH CHECK (
    public.can_upload_to_course(course_id)
    AND (uploaded_by IS NULL OR uploaded_by = auth.uid())
  );

CREATE POLICY "equadoc_documents_update_reviewers"
  ON public.documents FOR UPDATE TO authenticated
  USING (public.can_review_in_course(course_id))
  WITH CHECK (public.can_review_in_course(course_id));

CREATE POLICY "equadoc_documents_delete_uploaders"
  ON public.documents FOR DELETE TO authenticated
  USING (public.can_upload_to_course(course_id));

-- Table 5: issues
CREATE POLICY "equadoc_issues_select_members"
  ON public.issues FOR SELECT TO authenticated
  USING (public.is_document_course_member(document_id));

CREATE POLICY "equadoc_issues_insert_uploaders"
  ON public.issues FOR INSERT TO authenticated
  WITH CHECK (public.can_upload_for_document(document_id));

CREATE POLICY "equadoc_issues_update_reviewers"
  ON public.issues FOR UPDATE TO authenticated
  USING (public.can_review_for_document(document_id))
  WITH CHECK (public.can_review_for_document(document_id));

CREATE POLICY "equadoc_issues_delete_uploaders"
  ON public.issues FOR DELETE TO authenticated
  USING (public.can_upload_for_document(document_id));

-- Table 6: fixes
CREATE POLICY "equadoc_fixes_select_members"
  ON public.fixes FOR SELECT TO authenticated
  USING (public.is_issue_course_member(issue_id));

CREATE POLICY "equadoc_fixes_insert_uploaders_or_reviewers"
  ON public.fixes FOR INSERT TO authenticated
  WITH CHECK (
    public.can_upload_for_issue(issue_id)
    OR public.can_review_for_issue(issue_id)
  );

CREATE POLICY "equadoc_fixes_update_reviewers"
  ON public.fixes FOR UPDATE TO authenticated
  USING (public.can_review_for_issue(issue_id))
  WITH CHECK (public.can_review_for_issue(issue_id));

CREATE POLICY "equadoc_fixes_delete_uploaders"
  ON public.fixes FOR DELETE TO authenticated
  USING (public.can_upload_for_issue(issue_id));

-- Table 7: accessible_outputs (append-only versioned releases v1, v2, ...)
CREATE POLICY "equadoc_accessible_outputs_select_members"
  ON public.accessible_outputs FOR SELECT TO authenticated
  USING (public.is_document_course_member(document_id));

CREATE POLICY "equadoc_accessible_outputs_insert_publishers"
  ON public.accessible_outputs FOR INSERT TO authenticated
  WITH CHECK (
    public.can_publish_for_document(document_id)
    AND NOT public.has_unverified_blocking_formulas(document_id)
  );

CREATE POLICY "equadoc_accessible_outputs_delete_lecturer"
  ON public.accessible_outputs FOR DELETE TO authenticated
  USING (public.get_course_role_for_document(document_id) = 'lecturer');

-- Table 8: reader_reports
CREATE POLICY "equadoc_reader_reports_select_members"
  ON public.reader_reports FOR SELECT TO authenticated
  USING (public.is_issue_course_member(issue_id));

CREATE POLICY "equadoc_reader_reports_insert_members"
  ON public.reader_reports FOR INSERT TO authenticated
  WITH CHECK (
    public.is_issue_course_member(issue_id)
    AND reported_by = auth.uid()
  );

CREATE POLICY "equadoc_reader_reports_update_reviewers"
  ON public.reader_reports FOR UPDATE TO authenticated
  USING (public.can_review_for_issue(issue_id))
  WITH CHECK (public.can_review_for_issue(issue_id));

CREATE POLICY "equadoc_reader_reports_delete_reporter_or_reviewer"
  ON public.reader_reports FOR DELETE TO authenticated
  USING (
    reported_by = auth.uid()
    OR public.can_review_for_issue(issue_id)
  );

-- -----------------------------------------------------------------------------
-- 5. Storage Bucket Policies (`equadoc-slides`, public = false)
-- -----------------------------------------------------------------------------

DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        policyname ILIKE '%equadoc%'
        OR COALESCE(qual, '') ILIKE '%equadoc-slides%'
        OR COALESCE(with_check, '') ILIKE '%equadoc-slides%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects;', pol.policyname);
  END LOOP;
END;
$$;

DO $$
BEGIN
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END;
$$;

CREATE POLICY "equadoc_slides_select_course_members"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'equadoc-slides'
    AND public.is_storage_path_course_member(name)
  );

CREATE POLICY "equadoc_slides_insert_uploaders"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'equadoc-slides'
    AND public.can_write_storage_path(name)
  );

CREATE POLICY "equadoc_slides_update_uploaders"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'equadoc-slides'
    AND public.can_write_storage_path(name)
  )
  WITH CHECK (
    bucket_id = 'equadoc-slides'
    AND public.can_write_storage_path(name)
  );

CREATE POLICY "equadoc_slides_delete_uploaders"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'equadoc-slides'
    AND public.can_write_storage_path(name)
  );

COMMIT;
