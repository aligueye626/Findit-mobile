import { getSupabaseClient } from '@/services/supabase/client';
import type { AppNotification, NotificationType } from '@/types';

export const NOTIFICATIONS_TABLE = 'notifications';

interface NotificationRow {
  id: string;
  user_id: string;
  sender_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  related_item_id: string | null;
  related_claim_id: string | null;
  related_conversation_id: string | null;
  is_read: boolean;
  created_at: string | null;
}

const NOTIFICATION_SELECT =
  'id, user_id, sender_id, type, title, body, related_item_id, related_claim_id, related_conversation_id, is_read, created_at';

function mapNotificationRow(row: NotificationRow): AppNotification {
  return {
    id: row.id,
    userId: row.user_id,
    senderId: row.sender_id,
    type: row.type,
    title: row.title,
    body: row.body,
    relatedItemId: row.related_item_id,
    relatedClaimId: row.related_claim_id,
    relatedConversationId: row.related_conversation_id,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

export function getNotificationErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  return message || 'Unable to load notifications.';
}

/**
 * Notification Center service backed by Supabase PostgreSQL + Realtime.
 * Notification rows are created strictly server-side by DB triggers / RPCs.
 */
export const notificationService = {
  subscribeToUserNotifications(
    userId: string,
    onData: (notifications: AppNotification[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchLatest = async () => {
      try {
        const { data, error } = await supabase
          .from(NOTIFICATIONS_TABLE)
          .select(NOTIFICATION_SELECT)
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(40)
          .returns<NotificationRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapNotificationRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load notifications.'));
        }
      }
    };

    fetchLatest();

    const channel = supabase
      .channel(`notifications-${userId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: NOTIFICATIONS_TABLE, filter: `user_id=eq.${userId}` },
        () => {
          fetchLatest();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  async markAsRead(notificationId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(NOTIFICATIONS_TABLE)
      .update({ is_read: true })
      .eq('id', notificationId);

    if (error) throw error;
  },

  async markAllAsRead(notificationIds: string[]): Promise<void> {
    if (notificationIds.length === 0) return;
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(NOTIFICATIONS_TABLE)
      .update({ is_read: true })
      .in('id', notificationIds);

    if (error) throw error;
  },
};
