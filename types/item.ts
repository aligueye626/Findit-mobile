export enum ItemType {
  LOST = 'LOST',
  FOUND = 'FOUND',
}

export enum ItemCategory {
  ELECTRONICS = 'Electronics',
  DOCUMENTS = 'Documents',
  BAGS = 'Bags',
  ACCESSORIES = 'Accessories',
  KEYS = 'Keys',
  CLOTHING = 'Clothing',
  OTHER = 'Other',
}

export enum ItemStatus {
  ACTIVE = 'ACTIVE',
  CLAIM_PENDING = 'CLAIM_PENDING',
  RETURNED = 'RETURNED',
  CLOSED = 'CLOSED',
}

/**
 * Publicly readable Lost/Found listing stored in Supabase `public.items`.
 * PRIVACY RULE: Private phone numbers must NEVER be stored on Item records.
 */
export interface Item {
  id: string;
  title: string;
  titleLower: string;
  description: string;
  category: ItemCategory;
  type: ItemType;
  location: string;
  /** ISO date string (YYYY-MM-DD) indicating when the item was lost or found */
  incidentDate: string;
  /** Public Supabase Storage URL, or null if no photo was attached */
  imageUrl: string | null;
  /** Supabase Storage object path used for safe cleanup on image replace/delete */
  imageStoragePath: string | null;
  ownerId: string;
  ownerName: string;
  ownerDepartment: string | null;
  /** Optional preference indicating whether owner allows private phone requests in Phase 4+ chat */
  allowPhoneContact: boolean;
  status: ItemStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateItemInput {
  title: string;
  description: string;
  category: ItemCategory;
  type: ItemType;
  location: string;
  incidentDate: string;
  localImageUri: string | null;
  allowPhoneContact: boolean;
}

export interface UpdateItemInput {
  title: string;
  description: string;
  category: ItemCategory;
  type: ItemType;
  location: string;
  incidentDate: string;
  status: ItemStatus;
  allowPhoneContact: boolean;
  /**
   * 'keep' = preserve existing imageUrl
   * 'remove' = delete existing image and set imageUrl = null
   * 'replace' = upload newLocalImageUri and delete old image
   */
  imageAction: 'keep' | 'remove' | 'replace';
  newLocalImageUri?: string | null;
}

export interface ItemFilter {
  query: string;
  type: ItemType | 'ALL';
  category: ItemCategory | 'ALL';
  location: string | 'ALL';
  status: ItemStatus | 'ALL';
}
