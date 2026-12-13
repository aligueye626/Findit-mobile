-- =============================================================================
-- FindIt (DAUST) — Relax Item Description & Claim Explanation Constraints
-- =============================================================================
-- Allows publishing items without requiring a text description and submitting
-- recovery claims without requiring a written explanation message.
-- =============================================================================

ALTER TABLE public.items
  DROP CONSTRAINT IF EXISTS items_description_check;

ALTER TABLE public.items
  ALTER COLUMN description SET DEFAULT '';

ALTER TABLE public.claims
  DROP CONSTRAINT IF EXISTS claims_initial_message_check;

ALTER TABLE public.claims
  ALTER COLUMN initial_message SET DEFAULT '';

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
    NEW.claimant_name || ' submitted a claim for "' || NEW.item_title || '". Accept to open a private chat.',
    NEW.item_id,
    NEW.id
  )
  ON CONFLICT (event_key) DO NOTHING;

  RETURN NEW;
END;
$$;
