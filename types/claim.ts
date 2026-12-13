import type { ItemType } from './item';

export enum ClaimStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  COMPLETED = 'COMPLETED',
}

export interface Claim {
  id: string;
  itemId: string;
  itemTitle: string;
  itemType: ItemType;
  itemLocation: string;
  itemImageUrl: string | null;
  claimantId: string;
  claimantName: string;
  ownerId: string;
  ownerName: string;
  initialMessage: string;
  status: ClaimStatus;
  conversationId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}
