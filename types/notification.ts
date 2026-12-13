export type NotificationType =
  | 'claim_received'
  | 'claim_accepted'
  | 'claim_rejected'
  | 'claim_completed'
  | 'new_message'
  | 'system';

export interface AppNotification {
  id: string;
  userId: string;
  senderId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  relatedItemId: string | null;
  relatedClaimId: string | null;
  relatedConversationId: string | null;
  isRead: boolean;
  createdAt: string | null;
}
