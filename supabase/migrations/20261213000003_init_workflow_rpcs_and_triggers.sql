-- =============================================================================
-- FindIt (DAUST) — Atomic Recovery RPCs & Server-Side Notification Triggers
-- =============================================================================
-- Every RPC explicitly verifies `auth.uid()` (or `public.is_admin()`) as its
-- first guard, sets `search_path = ''`, and revokes execute from `PUBLIC`/`anon`.
-- =============================================================================

-- 1. Trigger: Notify item owner automatically when a new claim is submitted
CREATE OR REPLACE FUNCTION private.notify_on_claim_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.notifications (
    event_key,
    user_id,
    sender_id,
    type,
    title,
    body,
    related_item_id,
    related_claim_id
  )
  VALUES (
    'claim_created_' || NEW.id::TEXT,
    NEW.owner_id,
    NEW.claimant_id,
    'claim_received'::public.notification_type,
    'New Recovery Claim',
    NEW.claimant_name || ' submitted a claim for "' || NEW.item_title || '". Review their message to accept or reject.',
    NEW.item_id,
    NEW.id
  )
  ON CONFLICT (event_key) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_claim_after_insert ON public.claims;
CREATE TRIGGER on_claim_after_insert
  AFTER INSERT ON public.claims
  FOR EACH ROW
  EXECUTE FUNCTION private.notify_on_claim_created();

-- 2. Trigger: Fallback notification if owner edits item status directly to RETURNED
CREATE OR REPLACE FUNCTION private.notify_on_item_returned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_claim RECORD;
BEGIN
  IF OLD.status = 'RETURNED'::public.item_status OR NEW.status <> 'RETURNED'::public.item_status THEN
    RETURN NEW;
  END IF;

  FOR v_claim IN
    SELECT id, claimant_id, conversation_id
    FROM public.claims
    WHERE item_id = NEW.id
      AND status IN ('ACCEPTED'::public.claim_status, 'COMPLETED'::public.claim_status)
  LOOP
    INSERT INTO public.notifications (
      event_key,
      user_id,
      sender_id,
      type,
      title,
      body,
      related_item_id,
      related_claim_id,
      related_conversation_id
    )
    VALUES (
      'item_returned_' || NEW.id::TEXT || '_' || v_claim.id::TEXT,
      v_claim.claimant_id,
      NEW.owner_id,
      'claim_completed'::public.notification_type,
      'Item Marked as Returned',
      NEW.owner_name || ' marked "' || NEW.title || '" as returned.',
      NEW.id,
      v_claim.id,
      v_claim.conversation_id
    )
    ON CONFLICT (event_key) DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_item_after_update_returned ON public.items;
CREATE TRIGGER on_item_after_update_returned
  AFTER UPDATE OF status ON public.items
  FOR EACH ROW
  EXECUTE FUNCTION private.notify_on_item_returned();

-- 3. RPC: Owner accepts a PENDING claim atomically
CREATE OR REPLACE FUNCTION public.accept_claim(p_claim_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_claim public.claims%ROWTYPE;
  v_conv_id UUID;
  v_opening_text TEXT := 'Claim accepted! Use this private chat to verify details and arrange a safe campus handoff.';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_claim
  FROM public.claims
  WHERE id = p_claim_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found';
  END IF;

  IF v_claim.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the item owner can accept this claim';
  END IF;

  IF v_claim.status <> 'PENDING'::public.claim_status THEN
    RAISE EXCEPTION 'Only pending claims can be accepted';
  END IF;

  INSERT INTO public.conversations (
    item_id,
    claim_id,
    owner_id,
    claimant_id,
    owner_name,
    claimant_name,
    item_title,
    item_type,
    item_location,
    item_image_url,
    owner_unread_count,
    claimant_unread_count,
    last_message,
    last_message_sender_id,
    last_message_at
  )
  VALUES (
    v_claim.item_id,
    v_claim.id,
    v_claim.owner_id,
    v_claim.claimant_id,
    v_claim.owner_name,
    v_claim.claimant_name,
    v_claim.item_title,
    v_claim.item_type,
    v_claim.item_location,
    v_claim.item_image_url,
    0,
    1,
    v_opening_text,
    v_claim.owner_id,
    NOW()
  )
  RETURNING id INTO v_conv_id;

  INSERT INTO public.messages (
    conversation_id,
    sender_id,
    text,
    is_system_opening
  )
  VALUES (
    v_conv_id,
    v_claim.owner_id,
    v_opening_text,
    TRUE
  );

  UPDATE public.claims
  SET status = 'ACCEPTED'::public.claim_status,
      conversation_id = v_conv_id,
      updated_at = NOW()
  WHERE id = v_claim.id;

  UPDATE public.items
  SET status = 'CLAIM_PENDING'::public.item_status,
      updated_at = NOW()
  WHERE id = v_claim.item_id;

  INSERT INTO public.notifications (
    event_key,
    user_id,
    sender_id,
    type,
    title,
    body,
    related_item_id,
    related_claim_id,
    related_conversation_id
  )
  VALUES (
    'claim_accepted_' || v_claim.id::TEXT,
    v_claim.claimant_id,
    v_claim.owner_id,
    'claim_accepted'::public.notification_type,
    'Claim Accepted',
    v_claim.owner_name || ' accepted your claim for "' || v_claim.item_title || '". Open private chat to arrange return.',
    v_claim.item_id,
    v_claim.id,
    v_conv_id
  )
  ON CONFLICT (event_key) DO NOTHING;

  RETURN v_conv_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_claim(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_claim(UUID) TO authenticated;

-- 4. RPC: Owner rejects a PENDING claim atomically
CREATE OR REPLACE FUNCTION public.reject_claim(p_claim_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_claim public.claims%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_claim
  FROM public.claims
  WHERE id = p_claim_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found';
  END IF;

  IF v_claim.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the item owner can reject this claim';
  END IF;

  IF v_claim.status <> 'PENDING'::public.claim_status THEN
    RAISE EXCEPTION 'Only pending claims can be rejected';
  END IF;

  UPDATE public.claims
  SET status = 'REJECTED'::public.claim_status,
      updated_at = NOW()
  WHERE id = v_claim.id;

  INSERT INTO public.notifications (
    event_key,
    user_id,
    sender_id,
    type,
    title,
    body,
    related_item_id,
    related_claim_id
  )
  VALUES (
    'claim_rejected_' || v_claim.id::TEXT,
    v_claim.claimant_id,
    v_claim.owner_id,
    'claim_rejected'::public.notification_type,
    'Claim Not Approved',
    v_claim.owner_name || ' could not verify your claim for "' || v_claim.item_title || '".',
    v_claim.item_id,
    v_claim.id
  )
  ON CONFLICT (event_key) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_claim(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_claim(UUID) TO authenticated;

-- 5. RPC: Owner completes recovery and marks linked item RETURNED
CREATE OR REPLACE FUNCTION public.complete_claim_return(p_claim_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_claim public.claims%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_claim
  FROM public.claims
  WHERE id = p_claim_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Claim not found';
  END IF;

  IF v_claim.owner_id <> v_uid THEN
    RAISE EXCEPTION 'Only the item owner can mark this item as returned';
  END IF;

  IF v_claim.status <> 'ACCEPTED'::public.claim_status THEN
    RAISE EXCEPTION 'Only an accepted claim can be marked as returned';
  END IF;

  UPDATE public.claims
  SET status = 'COMPLETED'::public.claim_status,
      updated_at = NOW()
  WHERE id = v_claim.id;

  UPDATE public.items
  SET status = 'RETURNED'::public.item_status,
      updated_at = NOW()
  WHERE id = v_claim.item_id;

  INSERT INTO public.notifications (
    event_key,
    user_id,
    sender_id,
    type,
    title,
    body,
    related_item_id,
    related_claim_id,
    related_conversation_id
  )
  VALUES (
    'item_returned_' || v_claim.item_id::TEXT || '_' || v_claim.id::TEXT,
    v_claim.claimant_id,
    v_claim.owner_id,
    'claim_completed'::public.notification_type,
    'Item Marked as Returned',
    v_claim.owner_name || ' confirmed that "' || v_claim.item_title || '" has been successfully returned.',
    v_claim.item_id,
    v_claim.id,
    v_claim.conversation_id
  )
  ON CONFLICT (event_key) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_claim_return(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_claim_return(UUID) TO authenticated;

-- 6. RPC: Send a private chat message atomically (updates last_message, unread counter & notification)
CREATE OR REPLACE FUNCTION public.send_chat_message(p_conversation_id UUID, p_text TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_conv public.conversations%ROWTYPE;
  v_trimmed TEXT := trim(COALESCE(p_text, ''));
  v_msg_id UUID;
  v_recipient_id UUID;
  v_sender_name TEXT;
  v_preview TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF char_length(v_trimmed) < 1 OR char_length(v_trimmed) > 1000 THEN
    RAISE EXCEPTION 'Message must be between 1 and 1000 characters';
  END IF;

  SELECT * INTO v_conv
  FROM public.conversations
  WHERE id = p_conversation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conversation not found';
  END IF;

  IF v_uid <> v_conv.owner_id AND v_uid <> v_conv.claimant_id THEN
    RAISE EXCEPTION 'Only authorized participants can send messages in this conversation';
  END IF;

  INSERT INTO public.messages (conversation_id, sender_id, text, is_system_opening)
  VALUES (v_conv.id, v_uid, v_trimmed, FALSE)
  RETURNING id INTO v_msg_id;

  IF v_uid = v_conv.owner_id THEN
    v_recipient_id := v_conv.claimant_id;
    v_sender_name := v_conv.owner_name;
    UPDATE public.conversations
    SET last_message = v_trimmed,
        last_message_sender_id = v_uid,
        last_message_at = NOW(),
        owner_unread_count = 0,
        claimant_unread_count = claimant_unread_count + 1
    WHERE id = v_conv.id;
  ELSE
    v_recipient_id := v_conv.owner_id;
    v_sender_name := v_conv.claimant_name;
    UPDATE public.conversations
    SET last_message = v_trimmed,
        last_message_sender_id = v_uid,
        last_message_at = NOW(),
        claimant_unread_count = 0,
        owner_unread_count = owner_unread_count + 1
    WHERE id = v_conv.id;
  END IF;

  v_preview := CASE WHEN char_length(v_trimmed) > 110 THEN left(v_trimmed, 107) || '...' ELSE v_trimmed END;

  INSERT INTO public.notifications (
    event_key,
    user_id,
    sender_id,
    type,
    title,
    body,
    related_item_id,
    related_claim_id,
    related_conversation_id
  )
  VALUES (
    'chat_msg_' || v_conv.id::TEXT || '_' || v_msg_id::TEXT,
    v_recipient_id,
    v_uid,
    'new_message'::public.notification_type,
    v_sender_name || ' · ' || v_conv.item_title,
    v_preview,
    v_conv.item_id,
    v_conv.claim_id,
    v_conv.id
  )
  ON CONFLICT (event_key) DO NOTHING;

  RETURN v_msg_id;
END;
$$;

REVOKE ALL ON FUNCTION public.send_chat_message(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_chat_message(UUID, TEXT) TO authenticated;

-- 7. RPC: Mark incoming messages as read & reset participant unread counter
CREATE OR REPLACE FUNCTION public.mark_conversation_read(p_conversation_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_conv public.conversations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_conv
  FROM public.conversations
  WHERE id = p_conversation_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_uid <> v_conv.owner_id AND v_uid <> v_conv.claimant_id THEN
    RAISE EXCEPTION 'Only authorized participants can mark this conversation read';
  END IF;

  UPDATE public.messages
  SET read_at = NOW()
  WHERE conversation_id = p_conversation_id
    AND sender_id <> v_uid
    AND read_at IS NULL;

  IF v_uid = v_conv.owner_id THEN
    UPDATE public.conversations SET owner_unread_count = 0 WHERE id = p_conversation_id;
  ELSE
    UPDATE public.conversations SET claimant_unread_count = 0 WHERE id = p_conversation_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_conversation_read(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(UUID) TO authenticated;

-- 8. RPC: Admin platform statistics (verified server-side via JWT app_metadata)
CREATE OR REPLACE FUNCTION public.get_admin_platform_stats()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'PERMISSION_DENIED: Verified administrator role required';
  END IF;

  RETURN jsonb_build_object(
    'totalUsers', (SELECT COUNT(*)::INT FROM public.profiles),
    'totalLostItems', (SELECT COUNT(*)::INT FROM public.items WHERE type = 'LOST'::public.item_type),
    'totalFoundItems', (SELECT COUNT(*)::INT FROM public.items WHERE type = 'FOUND'::public.item_type),
    'activeListings', (SELECT COUNT(*)::INT FROM public.items WHERE status = 'ACTIVE'::public.item_status),
    'returnedItems', (SELECT COUNT(*)::INT FROM public.items WHERE status = 'RETURNED'::public.item_status),
    'pendingReports', (SELECT COUNT(*)::INT FROM public.reports WHERE status = 'PENDING'::public.report_status)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_platform_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_platform_stats() TO authenticated;
