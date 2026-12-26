-- Background image drafting and deck deletion.

BEGIN;

-- One browser drafts a deck's image descriptions at a time; an expired lease can be taken over.
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS draft_lease_until timestamptz;

CREATE INDEX IF NOT EXISTS idx_issues_pending_drafts
  ON public.issues (document_id, page_number)
  WHERE (region_meta ->> 'draft_state') = 'pending';

-- Classroom courses: lecturers and TAs. Private study rooms: the uploader or the room's creator.
-- (Before this, any member of a private room could delete another member's deck.)
DROP POLICY IF EXISTS "equadoc_documents_delete_uploaders" ON public.documents;
DROP POLICY IF EXISTS "equadoc_documents_delete_staff_or_owner" ON public.documents;
CREATE POLICY "equadoc_documents_delete_staff_or_owner"
  ON public.documents FOR DELETE TO authenticated
  USING (
    CASE
      WHEN public.get_course_workspace_mode(course_id) = 'private_accommodation' THEN
        public.is_course_member(course_id)
        AND (uploaded_by = auth.uid() OR public.is_course_creator_self(course_id))
      ELSE
        public.get_course_role(course_id) IN ('lecturer', 'assistant')
    END
  );

COMMIT;
