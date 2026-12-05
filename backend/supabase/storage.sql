-- ============================================================================
-- Project Ittar (UBMA PUI R2 Pédagogie) — Supabase Private Storage Buckets & RLS
-- Idempotent script: safe to re-run in Supabase SQL Editor.
-- All file reads/writes are blocked for anon & authenticated client roles so
-- downloads occur strictly via backend-generated 60s Signed URLs (service_role).
-- ============================================================================

-- 1. Create or update the 2 private buckets (public = false)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'course-resources',
    'course-resources',
    false,
    52428800, -- 50 MB
    ARRAY[
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip',
      'application/x-zip-compressed',
      'application/json',
      'application/octet-stream',
      'text/plain',
      'text/markdown',
      'text/csv',
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'video/mp4',
      'video/webm',
      'video/quicktime',
      'audio/mpeg',
      'audio/wav',
      'audio/ogg',
      'audio/mp4',
      'audio/webm'
    ]
  ),
  (
    'absence-justifications',
    'absence-justifications',
    false,
    10485760, -- 10 MB
    ARRAY[
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp'
    ]
  )
ON CONFLICT (id) DO UPDATE
SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Restrictive RLS policies on storage.objects blocking anon & authenticated
-- Note: Supabase enables RLS on storage.objects by default, and service_role
-- bypasses RLS. Restrictive policies ensure no public/direct access is allowed
-- on 'course-resources' or 'absence-justifications' even if permissive rules exist.

DROP POLICY IF EXISTS "ittar_block_select_private_buckets" ON storage.objects;
CREATE POLICY "ittar_block_select_private_buckets"
  ON storage.objects
  AS RESTRICTIVE
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id NOT IN ('course-resources', 'absence-justifications'));

DROP POLICY IF EXISTS "ittar_block_insert_private_buckets" ON storage.objects;
CREATE POLICY "ittar_block_insert_private_buckets"
  ON storage.objects
  AS RESTRICTIVE
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id NOT IN ('course-resources', 'absence-justifications'));


DROP POLICY IF EXISTS "ittar_block_update_private_buckets" ON storage.objects;
CREATE POLICY "ittar_block_update_private_buckets"
  ON storage.objects
  AS RESTRICTIVE
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id NOT IN ('course-resources', 'absence-justifications'))
  WITH CHECK (bucket_id NOT IN ('course-resources', 'absence-justifications'));

DROP POLICY IF EXISTS "ittar_block_delete_private_buckets" ON storage.objects;
CREATE POLICY "ittar_block_delete_private_buckets"
  ON storage.objects
  AS RESTRICTIVE
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id NOT IN ('course-resources', 'absence-justifications'));
