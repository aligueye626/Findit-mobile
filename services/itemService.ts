import { getSupabaseClient } from '@/services/supabase/client';
import { deleteItemImage, uploadItemImage } from '@/services/storageService';
import {
  ItemCategory,
  ItemStatus,
  ItemType,
  type CreateItemInput,
  type Item,
  type ItemFilter,
  type UpdateItemInput,
} from '@/types';

export const ITEMS_TABLE = 'items';

interface ItemRow {
  id: string;
  title: string;
  description: string;
  category: ItemCategory;
  type: ItemType;
  location: string;
  incident_date: string;
  image_url: string | null;
  image_storage_path: string | null;
  owner_id: string;
  owner_name: string;
  owner_department: string | null;
  allow_phone_contact: boolean;
  status: ItemStatus;
  created_at: string | null;
  updated_at: string | null;
}

const ITEM_SELECT =
  'id, title, description, category, type, location, incident_date, image_url, image_storage_path, owner_id, owner_name, owner_department, allow_phone_contact, status, created_at, updated_at';

function mapItemRow(row: ItemRow): Item {
  return {
    id: row.id,
    title: row.title,
    titleLower: row.title.toLowerCase(),
    description: row.description,
    category: row.category,
    type: row.type,
    location: row.location,
    incidentDate: row.incident_date,
    imageUrl: row.image_url,
    imageStoragePath: row.image_storage_path,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    ownerDepartment: row.owner_department,
    allowPhoneContact: Boolean(row.allow_phone_contact),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getItemErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  const lower = message.toLowerCase();

  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'You do not have permission to perform this action on this item.';
  }
  if (lower.includes('payload too large') || lower.includes('maximum allowed size')) {
    return 'Selected image exceeds the 5 MB upload limit.';
  }
  if (lower.includes('network request failed') || lower.includes('failed to fetch')) {
    return 'Unable to reach FindIt servers. Check your internet connection and try again.';
  }

  return message || 'Something went wrong while communicating with FindIt servers.';
}

export interface CreateItemParams {
  ownerId: string;
  ownerName: string;
  ownerDepartment?: string | null;
  input: CreateItemInput;
  onUploadProgress?: (percent: number) => void;
}

export interface UpdateItemParams {
  existingItem: Item;
  editorId: string;
  isAdmin: boolean;
  input: UpdateItemInput;
  onUploadProgress?: (percent: number) => void;
}

export interface DeleteItemParams {
  item: Item;
  requesterId: string;
  isAdmin: boolean;
}

export const itemService = {
  /**
   * Lists publicly available Lost & Found items.
   * Returned items are always excluded at the PostgreSQL query level so they
   * remain preserved in the database for history/chat/admin views without
   * appearing in active student listings or search results.
   */
  async listItems(filter: Partial<ItemFilter> = {}, maxResults = 60): Promise<Item[]> {
    const supabase = getSupabaseClient();
    let req = supabase
      .from(ITEMS_TABLE)
      .select(ITEM_SELECT)
      .neq('status', ItemStatus.RETURNED)
      .order('created_at', { ascending: false })
      .limit(maxResults);

    if (filter.type && filter.type !== 'ALL') {
      req = req.eq('type', filter.type);
    }
    if (filter.category && filter.category !== 'ALL') {
      req = req.eq('category', filter.category);
    }
    if (filter.location && filter.location !== 'ALL') {
      req = req.eq('location', filter.location);
    }
    if (filter.status && filter.status !== 'ALL') {
      req = req.eq('status', filter.status);
    }
    if (filter.query && filter.query.trim().length > 0) {
      req = req.ilike('title', `%${filter.query.trim()}%`);
    }

    const { data, error } = await req.returns<ItemRow[]>();
    if (error) throw error;
    return (data ?? []).map(mapItemRow);
  },

  /**
   * Real-time subscription for filtered active listings (Search / Lost / Found / Category / Location).
   * Excludes RETURNED items at the Supabase query level and removes them immediately on status update.
   */
  subscribeToItems(
    filter: Partial<ItemFilter>,
    maxResults: number,
    onData: (items: Item[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchFiltered = async () => {
      try {
        const items = await itemService.listItems(filter, maxResults);
        if (active) {
          onData(items);
        }
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load items.'));
        }
      }
    };

    fetchFiltered();

    const channel = supabase
      .channel(`items-search-${Date.now()}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: ITEMS_TABLE },
        () => {
          fetchFiltered();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  subscribeToRecentItems(
    maxResults: number,
    onData: (items: Item[]) => void,
    onError: (error: Error) => void,
    options?: { includeReturned?: boolean },
  ): () => void {
    const supabase = getSupabaseClient();
    const includeReturned = Boolean(options?.includeReturned);
    let active = true;

    const fetchLatest = async () => {
      try {
        let req = supabase
          .from(ITEMS_TABLE)
          .select(ITEM_SELECT)
          .order('created_at', { ascending: false })
          .limit(maxResults);

        if (!includeReturned) {
          req = req.neq('status', ItemStatus.RETURNED);
        }

        const { data, error } = await req.returns<ItemRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapItemRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load items.'));
        }
      }
    };

    fetchLatest();

    const channel = supabase
      .channel(`items-recent-${Date.now()}-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: ITEMS_TABLE },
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

  subscribeToUserItems(
    ownerId: string,
    onData: (items: Item[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchOwned = async () => {
      try {
        const { data, error } = await supabase
          .from(ITEMS_TABLE)
          .select(ITEM_SELECT)
          .eq('owner_id', ownerId)
          .order('created_at', { ascending: false })
          .returns<ItemRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapItemRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load your items.'));
        }
      }
    };

    fetchOwned();

    const channel = supabase
      .channel(`items-user-${ownerId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: ITEMS_TABLE, filter: `owner_id=eq.${ownerId}` },
        () => {
          fetchOwned();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  async listUserItems(ownerId: string): Promise<Item[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(ITEMS_TABLE)
      .select(ITEM_SELECT)
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false })
      .returns<ItemRow[]>();

    if (error) throw error;
    return (data ?? []).map(mapItemRow);
  },

  async getItemById(itemId: string): Promise<Item | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(ITEMS_TABLE)
      .select(ITEM_SELECT)
      .eq('id', itemId)
      .maybeSingle<ItemRow>();

    if (error) throw error;
    return data ? mapItemRow(data) : null;
  },

  subscribeToItemById(
    itemId: string,
    onData: (item: Item | null) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchOne = async () => {
      try {
        const { data, error } = await supabase
          .from(ITEMS_TABLE)
          .select(ITEM_SELECT)
          .eq('id', itemId)
          .maybeSingle<ItemRow>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData(data ? mapItemRow(data) : null);
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load item details.'));
        }
      }
    };

    fetchOne();

    const channel = supabase
      .channel(`item-detail-${itemId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: ITEMS_TABLE, filter: `id=eq.${itemId}` },
        () => {
          fetchOne();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  async createItem({
    ownerId,
    ownerName,
    ownerDepartment = null,
    input,
    onUploadProgress,
  }: CreateItemParams): Promise<Item> {
    const supabase = getSupabaseClient();
    const itemId = generateUuidV4();

    let imageUrl: string | null = null;
    let imageStoragePath: string | null = null;

    if (input.localImageUri) {
      const uploaded = await uploadItemImage({
        ownerId,
        itemId,
        localUri: input.localImageUri,
        onProgress: onUploadProgress,
      });
      imageUrl = uploaded.downloadUrl;
      imageStoragePath = uploaded.storagePath;
    }

    const { data, error } = await supabase
      .from(ITEMS_TABLE)
      .insert({
        id: itemId,
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        type: input.type,
        location: input.location,
        incident_date: input.incidentDate,
        image_url: imageUrl,
        image_storage_path: imageStoragePath,
        owner_id: ownerId,
        owner_name: ownerName.trim() || 'DAUST Member',
        owner_department: ownerDepartment?.trim() || null,
        allow_phone_contact: Boolean(input.allowPhoneContact),
        status: ItemStatus.ACTIVE,
      })
      .select(ITEM_SELECT)
      .single<ItemRow>();

    if (error) {
      if (imageStoragePath) {
        await deleteItemImage({ imageStoragePath });
      }
      throw error;
    }

    return mapItemRow(data);
  },

  async updateItem({
    existingItem,
    editorId,
    isAdmin,
    input,
    onUploadProgress,
  }: UpdateItemParams): Promise<Item> {
    if (existingItem.ownerId !== editorId && !isAdmin) {
      throw new Error('Only the item owner or an authorized administrator can edit this listing.');
    }

    const supabase = getSupabaseClient();
    let nextImageUrl: string | null = existingItem.imageUrl;
    let nextImageStoragePath: string | null = existingItem.imageStoragePath;
    let uploadedNewPath: string | null = null;

    if (input.imageAction === 'replace' && input.newLocalImageUri) {
      const uploaded = await uploadItemImage({
        ownerId: existingItem.ownerId,
        itemId: existingItem.id,
        localUri: input.newLocalImageUri,
        onProgress: onUploadProgress,
      });
      nextImageUrl = uploaded.downloadUrl;
      nextImageStoragePath = uploaded.storagePath;
      uploadedNewPath = uploaded.storagePath;
    } else if (input.imageAction === 'remove') {
      nextImageUrl = null;
      nextImageStoragePath = null;
    }

    const { data, error } = await supabase
      .from(ITEMS_TABLE)
      .update({
        title: input.title.trim(),
        description: input.description.trim(),
        category: input.category,
        type: input.type,
        location: input.location,
        incident_date: input.incidentDate,
        status: input.status,
        allow_phone_contact: Boolean(input.allowPhoneContact),
        image_url: nextImageUrl,
        image_storage_path: nextImageStoragePath,
      })
      .eq('id', existingItem.id)
      .select(ITEM_SELECT)
      .single<ItemRow>();

    if (error) {
      if (uploadedNewPath) {
        await deleteItemImage({ imageStoragePath: uploadedNewPath });
      }
      throw error;
    }

    if (
      (input.imageAction === 'remove' || input.imageAction === 'replace') &&
      (existingItem.imageStoragePath || existingItem.imageUrl)
    ) {
      await deleteItemImage({
        imageStoragePath: existingItem.imageStoragePath,
        imageUrl: existingItem.imageUrl,
      });
    }

    return mapItemRow(data);
  },

  async deleteItem({ item, requesterId, isAdmin }: DeleteItemParams): Promise<void> {
    if (item.ownerId !== requesterId && !isAdmin) {
      throw new Error('Only the item owner or an authorized administrator can delete this listing.');
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.from(ITEMS_TABLE).delete().eq('id', item.id);
    if (error) throw error;

    if (item.imageStoragePath || item.imageUrl) {
      await deleteItemImage({
        imageStoragePath: item.imageStoragePath,
        imageUrl: item.imageUrl,
      });
    }
  },
};
