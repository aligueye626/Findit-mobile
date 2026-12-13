import type { ItemType } from './item';

/**
 * Private one-to-one recovery conversation linked to an accepted Claim and Item.
 * Accessible ONLY to the two UIDs in `participantIds`.
 */
export interface Conversation {
  id: string;
  itemId: string;
  itemTitle: string;
  itemType: ItemType;
  itemLocation: string;
  itemImageUrl: string | null;
  claimId: string;
  ownerId: string;
  claimantId: string;
  participantIds: [string, string];
  participantNames: Record<string, string>;
  /**
   * Explicit consent-gated phone numbers shared inside this private conversation only.
   * Keyed by sharer UID. Never readable outside `participantIds` and never placed on public items.
   */
  sharedPhones: Record<string, string>;
  lastMessage: string;
  lastMessageSenderId: string | null;
  lastMessageAt: string | null;
  /** Unread message count keyed by participant UID */
  unreadBy: Record<string, number>;
  createdAt: string | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: string | null;
  readAt: string | null;
}
