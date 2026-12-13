-- =============================================================================
-- FindIt (DAUST) — Phase M2-M5 Core Tables, Indexes, Storage Bucket, RLS & Realtime
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'item_type') THEN
    CREATE TYPE public.item_type AS ENUM ('LOST', 'FOUND');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'item_category') THEN
    CREATE TYPE public.item_category AS ENUM (
      'Electronics', 'Documents', 'Bags', 'Accessories', 'Keys', 'Clothing', 'Other'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'item_status') THEN
    CREATE TYPE public.item_status AS ENUM ('ACTIVE', 'CLAIM_PENDING', 'RETURNED', 'CLOSED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'claim_status') THEN
    CREATE TYPE public.claim_status AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'report_status') THEN
    CREATE TYPE public.report_status AS ENUM ('PENDING', 'RESOLVED', 'DISMISSED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
    CREATE TYPE public.notification_type AS ENUM (
      'claim_received', 'claim_accepted', 'claim_rejected',
      'claim_completed', 'new_message', 'system'
    );
  END IF;
END
$$;

-- 1. Private Device Push Tokens
CREATE TABLE IF NOT EXISTS public.push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  token TEXT NOT NULL CHECK (char_length(trim(token)) > 0),
  provider TEXT NOT NULL CHECK (provider IN ('expo', 'fcm')),
  platform TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, token)
);

REVOKE ALL ON public.push_tokens FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_tokens TO authenticated;
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_tokens_owner_all" ON public.push_tokens;
CREATE POLICY "push_tokens_owner_all"
  ON public.push_tokens
  FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 2. Lost & Found Items (NEVER contains private phone numbers)
CREATE TABLE IF NOT EXISTS public.items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  category public.item_category NOT NULL,
  type public.item_type NOT NULL,
  location TEXT NOT NULL CHECK (char_length(trim(location)) > 0),
  incident_date DATE NOT NULL,
  image_url TEXT,
  image_storage_path TEXT,
  owner_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  owner_name TEXT NOT NULL CHECK (char_length(trim(owner_name)) > 0),
  owner_department TEXT,
  allow_phone_contact BOOLEAN NOT NULL DEFAULT FALSE,
  status public.item_status NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON public.items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.items TO authenticated;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "items_select_authenticated" ON public.items;
CREATE POLICY "items_select_authenticated"
  ON public.items
  FOR SELECT
  TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "items_insert_own" ON public.items;
CREATE POLICY "items_insert_own"
  ON public.items
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = owner_id
    AND status = 'ACTIVE'::public.item_status
  );

DROP POLICY IF EXISTS "items_update_owner_or_admin" ON public.items;
CREATE POLICY "items_update_owner_or_admin"
  ON public.items
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = owner_id OR public.is_admin());

DROP POLICY IF EXISTS "items_delete_owner_or_admin" ON public.items;
CREATE POLICY "items_delete_owner_or_admin"
  ON public.items
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id OR public.is_admin());

CREATE OR REPLACE FUNCTION private.guard_item_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'Cannot reassign item ownership';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify item created_at';
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_item_before_update ON public.items;
CREATE TRIGGER on_item_before_update
  BEFORE UPDATE ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_item_immutable_columns();

-- 3. Claims (Prevents self-claim and duplicate claims per item/claimant)
CREATE TABLE IF NOT EXISTS public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  claimant_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  claimant_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  item_title TEXT NOT NULL,
  item_type public.item_type NOT NULL,
  item_location TEXT NOT NULL,
  item_image_url TEXT,
  initial_message TEXT NOT NULL CHECK (char_length(trim(initial_message)) >= 10),
  status public.claim_status NOT NULL DEFAULT 'PENDING',
  conversation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_id, claimant_id),
  CHECK (claimant_id <> owner_id)
);

REVOKE ALL ON public.claims FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.claims TO authenticated;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "claims_select_participants_or_admin" ON public.claims;
CREATE POLICY "claims_select_participants_or_admin"
  ON public.claims
  FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) IN (claimant_id, owner_id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "claims_insert_claimant" ON public.claims;
CREATE POLICY "claims_insert_claimant"
  ON public.claims
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = claimant_id
    AND claimant_id <> owner_id
    AND status = 'PENDING'::public.claim_status
    AND conversation_id IS NULL
    AND EXISTS (
      SELECT 1 FROM public.items i
      WHERE i.id = item_id
        AND i.owner_id = claims.owner_id
        AND i.status IN ('ACTIVE'::public.item_status, 'CLAIM_PENDING'::public.item_status)
    )
  );

DROP POLICY IF EXISTS "claims_update_owner_or_admin" ON public.claims;
CREATE POLICY "claims_update_owner_or_admin"
  ON public.claims
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = owner_id OR public.is_admin())
  WITH CHECK ((SELECT auth.uid()) = owner_id OR public.is_admin());

DROP POLICY IF EXISTS "claims_delete_admin" ON public.claims;
CREATE POLICY "claims_delete_admin"
  ON public.claims
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4. Private 1-to-1 Conversations (Linked strictly to an accepted Claim & Item)
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  claim_id UUID NOT NULL UNIQUE REFERENCES public.claims(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  claimant_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  owner_name TEXT NOT NULL,
  claimant_name TEXT NOT NULL,
  item_title TEXT NOT NULL,
  item_type public.item_type NOT NULL,
  item_location TEXT NOT NULL,
  item_image_url TEXT,
  owner_shared_phone TEXT,
  claimant_shared_phone TEXT,
  owner_unread_count INTEGER NOT NULL DEFAULT 0,
  claimant_unread_count INTEGER NOT NULL DEFAULT 0,
  last_message TEXT NOT NULL DEFAULT '',
  last_message_sender_id UUID,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (owner_id <> claimant_id)
);

REVOKE ALL ON public.conversations FROM anon;
GRANT SELECT, UPDATE ON public.conversations TO authenticated;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "conversations_select_participants" ON public.conversations;
CREATE POLICY "conversations_select_participants"
  ON public.conversations
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) IN (owner_id, claimant_id));

DROP POLICY IF EXISTS "conversations_update_participants" ON public.conversations;
CREATE POLICY "conversations_update_participants"
  ON public.conversations
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) IN (owner_id, claimant_id))
  WITH CHECK ((SELECT auth.uid()) IN (owner_id, claimant_id));

CREATE OR REPLACE FUNCTION private.guard_conversation_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.item_id IS DISTINCT FROM OLD.item_id
       OR NEW.claim_id IS DISTINCT FROM OLD.claim_id
       OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.claimant_id IS DISTINCT FROM OLD.claimant_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Conversation identity and participants are immutable';
    END IF;

    -- Each participant may only modify their own opt-in shared phone field
    IF NEW.owner_shared_phone IS DISTINCT FROM OLD.owner_shared_phone
       AND (SELECT auth.uid()) <> OLD.owner_id THEN
      RAISE EXCEPTION 'Only the item owner can update owner_shared_phone';
    END IF;

    IF NEW.claimant_shared_phone IS DISTINCT FROM OLD.claimant_shared_phone
       AND (SELECT auth.uid()) <> OLD.claimant_id THEN
      RAISE EXCEPTION 'Only the claimant can update claimant_shared_phone';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_conversation_before_update ON public.conversations;
CREATE TRIGGER on_conversation_before_update
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW
  EXECUTE FUNCTION private.guard_conversation_updates();

-- 5. Private Chat Messages
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(trim(text)) BETWEEN 1 AND 1000),
  is_system_opening BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);

REVOKE ALL ON public.messages FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.messages TO authenticated;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "messages_select_participants" ON public.messages;
CREATE POLICY "messages_select_participants"
  ON public.messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (SELECT auth.uid()) IN (c.owner_id, c.claimant_id)
    )
  );

DROP POLICY IF EXISTS "messages_insert_participant_sender" ON public.messages;
CREATE POLICY "messages_insert_participant_sender"
  ON public.messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = sender_id
    AND read_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (SELECT auth.uid()) IN (c.owner_id, c.claimant_id)
    )
  );

DROP POLICY IF EXISTS "messages_update_read_receipt" ON public.messages;
CREATE POLICY "messages_update_read_receipt"
  ON public.messages
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) <> sender_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND (SELECT auth.uid()) IN (c.owner_id, c.claimant_id)
    )
  )
  WITH CHECK (
    (SELECT auth.uid()) <> sender_id
  );

-- 6. Notification Center (Created strictly server-side; client can only read and mark is_read)
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.profiles(uid) ON DELETE SET NULL,
  type public.notification_type NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  related_item_id UUID REFERENCES public.items(id) ON DELETE SET NULL,
  related_claim_id UUID REFERENCES public.claims(id) ON DELETE SET NULL,
  related_conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON public.notifications FROM anon;
GRANT SELECT, UPDATE (is_read) ON public.notifications TO authenticated;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_update_own_read" ON public.notifications;
CREATE POLICY "notifications_update_own_read"
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 7. Inappropriate Listing Reports
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  reporter_name TEXT NOT NULL,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  item_title TEXT NOT NULL,
  item_owner_id UUID NOT NULL REFERENCES public.profiles(uid) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
  details TEXT,
  status public.report_status NOT NULL DEFAULT 'PENDING',
  resolved_by UUID REFERENCES public.profiles(uid) ON DELETE SET NULL,
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (item_id, reporter_id),
  CHECK (reporter_id <> item_owner_id)
);

REVOKE ALL ON public.reports FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reports TO authenticated;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reports_select_own_or_admin" ON public.reports;
CREATE POLICY "reports_select_own_or_admin"
  ON public.reports
  FOR SELECT
  TO authenticated
  USING (public.is_admin() OR (SELECT auth.uid()) = reporter_id);

DROP POLICY IF EXISTS "reports_insert_student" ON public.reports;
CREATE POLICY "reports_insert_student"
  ON public.reports
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = reporter_id
    AND reporter_id <> item_owner_id
    AND status = 'PENDING'::public.report_status
    AND resolved_by IS NULL
    AND EXISTS (
      SELECT 1 FROM public.items i WHERE i.id = item_id
    )
  );

DROP POLICY IF EXISTS "reports_update_admin" ON public.reports;
CREATE POLICY "reports_update_admin"
  ON public.reports
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "reports_delete_admin" ON public.reports;
CREATE POLICY "reports_delete_admin"
  ON public.reports
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_items_created_at ON public.items (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_type_status_created ON public.items (type, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_category_created ON public.items (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_location_created ON public.items (location, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_owner_created ON public.items (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_title_trgm ON public.items USING GIN (title extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_claims_owner_created ON public.claims (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claims_claimant_created ON public.claims (claimant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claims_item_status ON public.claims (item_id, status);

CREATE INDEX IF NOT EXISTS idx_conversations_owner_last ON public.conversations (owner_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_claimant_last ON public.conversations (claimant_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON public.messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON public.reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON public.push_tokens (user_id);

-- Supabase Storage Bucket (`item-images`, 5 MB max, image MIME types only)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-images',
  'item-images',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "item_images_select_public" ON storage.objects;
CREATE POLICY "item_images_select_public"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'item-images');

DROP POLICY IF EXISTS "item_images_insert_own_folder" ON storage.objects;
CREATE POLICY "item_images_insert_own_folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'item-images'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "item_images_update_own_folder" ON storage.objects;
CREATE POLICY "item_images_update_own_folder"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'item-images'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'item-images'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "item_images_delete_owner_or_admin" ON storage.objects;
CREATE POLICY "item_images_delete_owner_or_admin"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'item-images'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
      OR public.is_admin()
    )
  );

-- Enable Supabase Realtime on core tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['items', 'claims', 'conversations', 'messages', 'notifications', 'reports']
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END
$$;
