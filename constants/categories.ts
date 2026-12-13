import type { Ionicons } from '@expo/vector-icons';
import { ItemCategory, ItemStatus } from '@/types';
import type { BadgeTone } from '@/components/ui/Badge';

export interface CategoryMeta {
  id: ItemCategory;
  label: string;
  shortLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  tintBg: string;
  tintColor: string;
}

export const ITEM_CATEGORIES: CategoryMeta[] = [
  {
    id: ItemCategory.ELECTRONICS,
    label: 'Electronics',
    shortLabel: 'Electronics',
    icon: 'laptop-outline',
    tintBg: '#EFF6FF',
    tintColor: '#2563EB',
  },
  {
    id: ItemCategory.DOCUMENTS,
    label: 'Documents',
    shortLabel: 'Documents',
    icon: 'document-text-outline',
    tintBg: '#ECFDF5',
    tintColor: '#059669',
  },
  {
    id: ItemCategory.BAGS,
    label: 'Bags',
    shortLabel: 'Bags',
    icon: 'briefcase-outline',
    tintBg: '#F5F3FF',
    tintColor: '#7C3AED',
  },
  {
    id: ItemCategory.ACCESSORIES,
    label: 'Accessories',
    shortLabel: 'Accessories',
    icon: 'watch-outline',
    tintBg: '#FDF2F8',
    tintColor: '#DB2777',
  },
  {
    id: ItemCategory.KEYS,
    label: 'Keys',
    shortLabel: 'Keys',
    icon: 'key-outline',
    tintBg: '#FFFBEB',
    tintColor: '#D97706',
  },
  {
    id: ItemCategory.CLOTHING,
    label: 'Clothing',
    shortLabel: 'Clothing',
    icon: 'shirt-outline',
    tintBg: '#FFF7ED',
    tintColor: '#EA580C',
  },
  {
    id: ItemCategory.OTHER,
    label: 'Other',
    shortLabel: 'Other',
    icon: 'cube-outline',
    tintBg: '#F1F5F9',
    tintColor: '#475569',
  },
];

export const CATEGORY_MAP: Record<ItemCategory, CategoryMeta> = ITEM_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ItemCategory, CategoryMeta>,
);

export const ITEM_STATUS_LIST: ItemStatus[] = [
  ItemStatus.ACTIVE,
  ItemStatus.CLAIM_PENDING,
  ItemStatus.RETURNED,
  ItemStatus.CLOSED,
];

export const ITEM_STATUS_META: Record<
  ItemStatus,
  { label: string; tone: BadgeTone; icon: keyof typeof Ionicons.glyphMap }
> = {
  [ItemStatus.ACTIVE]: {
    label: 'Active',
    tone: 'primary',
    icon: 'radio-button-on-outline',
  },
  [ItemStatus.CLAIM_PENDING]: {
    label: 'Claim Pending',
    tone: 'warning',
    icon: 'hourglass-outline',
  },
  [ItemStatus.RETURNED]: {
    label: 'Returned',
    tone: 'success',
    icon: 'checkmark-done-circle-outline',
  },
  [ItemStatus.CLOSED]: {
    label: 'Closed',
    tone: 'neutral',
    icon: 'lock-closed-outline',
  },
};

/**
 * Centralized DAUST Campus Locations list.
 * Update this array to add, rename, or reorganize campus locations app-wide.
 */
export const DAUST_CAMPUS_LOCATIONS: string[] = [
  'Main Academic Building',
  'Engineering & Robotics Lab',
  'Library & Study Commons',
  'Student Residence Hall A',
  'Student Residence Hall B',
  'Cafeteria & Dining Hall',
  'Sports Complex & Court',
  'Administration Block',
  'Campus Shuttle & Main Gate',
  'Other Campus Area',
];
