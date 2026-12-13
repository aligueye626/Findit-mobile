-- =============================================================================
-- FindIt (DAUST) — Advisor Hardening: FK Covering Indexes & SECURITY INVOKER RPCs
-- =============================================================================

-- Switch read/participant-only RPCs to SECURITY INVOKER so RLS applies directly
ALTER FUNCTION public.get_admin_platform_stats() SECURITY INVOKER;
ALTER FUNCTION public.mark_conversation_read(UUID) SECURITY INVOKER;

-- Add covering indexes for all foreign keys reported by Supabase Performance Advisor
CREATE INDEX IF NOT EXISTS idx_conversations_item_id ON public.conversations (item_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON public.messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_notifications_related_item_id ON public.notifications (related_item_id);
CREATE INDEX IF NOT EXISTS idx_notifications_related_claim_id ON public.notifications (related_claim_id);
CREATE INDEX IF NOT EXISTS idx_notifications_related_conversation_id ON public.notifications (related_conversation_id);
CREATE INDEX IF NOT EXISTS idx_notifications_sender_id ON public.notifications (sender_id);
CREATE INDEX IF NOT EXISTS idx_reports_item_owner_id ON public.reports (item_owner_id);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_id ON public.reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_resolved_by ON public.reports (resolved_by);
