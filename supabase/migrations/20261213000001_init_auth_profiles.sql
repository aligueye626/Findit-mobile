-- =============================================================================
-- FindIt (DAUST) — Phase M1: Supabase Auth, User Profiles & Row Level Security
-- =============================================================================
-- Security checklist applied:
--   1. Non-exposed `private` schema for SECURITY DEFINER trigger functions.
--   2. Authorization reads `auth.jwt() -> 'app_metadata' ->> 'role'` ONLY
--      (NEVER user-editable `user_metadata`).
--   3. RLS enabled on `public.profiles` with explicit `TO authenticated` role
--      targeting and `(select auth.uid())` initPlan optimization.
--   4. Explicit `GRANT` / `REVOKE` for Data API roles (`anon` denied).
--   5. Immutable columns (`uid`, `email`, `role`, `created_at`) guarded by
--      trigger so clients can never escalate their own role.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('student', 'admin');
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.profiles (
  uid UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  phone_number TEXT,
  profile_image TEXT,
  role public.user_role NOT NULL DEFAULT 'student',
  department TEXT,
  student_id TEXT,
  allow_phone_share_requests BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Explicit Data API permissions: block anonymous access, allow authenticated via RLS
REVOKE ALL ON public.profiles FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Trusted server-signed JWT admin check (SECURITY INVOKER — never reads user_metadata)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', FALSE);
$$;

-- RLS Policies on public.profiles
-- Private phone_number stays isolated to the profile owner or verified administrator.
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = uid
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = uid
    AND (
      role = 'student'::public.user_role
      OR (public.is_admin() AND role = 'admin'::public.user_role)
    )
  );

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = uid)
  WITH CHECK ((SELECT auth.uid()) = uid);

-- Trigger 1: Prevent authenticated clients from modifying immutable fields (`role`, `uid`, `email`, `created_at`)
CREATE OR REPLACE FUNCTION private.guard_profile_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF NEW.uid IS DISTINCT FROM OLD.uid THEN
      RAISE EXCEPTION 'Cannot modify profile uid';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Cannot modify profile email directly';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Cannot modify user role from client';
    END IF;
    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Cannot modify created_at timestamp';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_before_update ON public.profiles;
CREATE TRIGGER on_profile_before_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_profile_immutable_columns();

-- Trigger 2: Automatically create a `public.profiles` row when a user signs up via Supabase Auth.
-- Lives in non-exposed `private` schema with `SET search_path = ''`.
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_full_name TEXT;
  v_department TEXT;
  v_phone TEXT;
  v_role public.user_role;
BEGIN
  v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')), '');
  IF v_full_name IS NULL OR char_length(v_full_name) < 2 THEN
    v_full_name := COALESCE(NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'DAUST Member');
    IF char_length(v_full_name) < 2 THEN
      v_full_name := 'DAUST Member';
    END IF;
  END IF;

  v_department := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'department', '')), '');
  v_phone := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'phone_number', '')), '');

  -- Only trust server-controlled raw_app_meta_data for admin role; default strictly to student.
  IF COALESCE(NEW.raw_app_meta_data ->> 'role', '') = 'admin' THEN
    v_role := 'admin'::public.user_role;
  ELSE
    v_role := 'student'::public.user_role;
  END IF;

  INSERT INTO public.profiles (
    uid,
    full_name,
    email,
    phone_number,
    profile_image,
    role,
    department,
    allow_phone_share_requests
  )
  VALUES (
    NEW.id,
    v_full_name,
    lower(COALESCE(NEW.email, '')),
    v_phone,
    NULL,
    v_role,
    v_department,
    (v_phone IS NOT NULL)
  )
  ON CONFLICT (uid) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();
