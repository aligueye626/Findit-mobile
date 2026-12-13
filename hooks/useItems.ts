import { useCallback, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured } from '@/services/supabase/client';
import { getItemErrorMessage, itemService } from '@/services/itemService';
import type { Item, ItemCategory, ItemFilter, ItemStatus, ItemType } from '@/types';

/**
 * Real-time subscription to the latest Lost & Found listings in Supabase.
 */
export function useRecentItems(maxResults = 8) {
  const configured = isSupabaseConfigured();
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(configured);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!configured) {
      setIsLoading(false);
      setError('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local.');
      return;
    }

    setError(null);
    const unsubscribe = itemService.subscribeToRecentItems(
      maxResults,
      (nextItems) => {
        setItems(nextItems);
        setIsLoading(false);
        setIsRefreshing(false);
      },
      (err) => {
        setError(getItemErrorMessage(err));
        setIsLoading(false);
        setIsRefreshing(false);
      },
    );

    return unsubscribe;
  }, [configured, maxResults, reloadKey]);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    setReloadKey((k) => k + 1);
  }, []);

  return {
    items,
    isLoading,
    isRefreshing,
    error,
    refresh,
  };
}

/**
 * Browse & Search hook powered by Supabase PostgreSQL queries.
 * Re-queries Supabase when server-side filters (type, category, location, status) change,
 * and filters by title cleanly without external search infrastructure.
 */
export function useItems(initialFilter?: Partial<ItemFilter>) {
  const configured = isSupabaseConfigured();
  const [queryText, setQueryText] = useState<string>(initialFilter?.query ?? '');
  const [type, setType] = useState<ItemType | 'ALL'>(initialFilter?.type ?? 'ALL');
  const [category, setCategory] = useState<ItemCategory | 'ALL'>(
    initialFilter?.category ?? 'ALL',
  );
  const [location, setLocation] = useState<string | 'ALL'>(
    initialFilter?.location ?? 'ALL',
  );
  const [status, setStatus] = useState<ItemStatus | 'ALL'>(initialFilter?.status ?? 'ALL');

  const [fetchedItems, setFetchedItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(configured);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!configured) {
      setIsLoading(false);
      setIsRefreshing(false);
      setError('Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local.');
      return;
    }

    setError(null);
    const unsubscribe = itemService.subscribeToItems(
      { type, category, location, status },
      60,
      (results) => {
        setFetchedItems(results);
        setIsLoading(false);
        setIsRefreshing(false);
      },
      (err) => {
        setError(getItemErrorMessage(err));
        setIsLoading(false);
        setIsRefreshing(false);
      },
    );

    return unsubscribe;
  }, [configured, type, category, location, status, reloadKey]);

  const items = useMemo<Item[]>(() => {
    const normalized = queryText.trim().toLowerCase();
    if (!normalized) return fetchedItems;
    return fetchedItems.filter((item) => item.titleLower.includes(normalized));
  }, [fetchedItems, queryText]);

  const resetFilters = useCallback(() => {
    setQueryText('');
    setType('ALL');
    setCategory('ALL');
    setLocation('ALL');
    setStatus('ALL');
  }, []);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    setReloadKey((k) => k + 1);
  }, []);

  return {
    items,
    query: queryText,
    setQuery: setQueryText,
    type,
    setType,
    category,
    setCategory,
    location,
    setLocation,
    status,
    setStatus,
    resetFilters,
    isLoading,
    isRefreshing,
    error,
    refresh,
  };
}

/**
 * Real-time subscription to items owned by a specific authenticated user.
 */
export function useUserItems(ownerId: string | undefined) {
  const configured = isSupabaseConfigured();
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(configured && ownerId));
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!configured || !ownerId) {
      setItems([]);
      setIsLoading(false);
      return;
    }

    setError(null);
    const unsubscribe = itemService.subscribeToUserItems(
      ownerId,
      (nextItems) => {
        setItems(nextItems);
        setIsLoading(false);
        setIsRefreshing(false);
      },
      (err) => {
        setError(getItemErrorMessage(err));
        setIsLoading(false);
        setIsRefreshing(false);
      },
    );

    return unsubscribe;
  }, [configured, ownerId, reloadKey]);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    setReloadKey((k) => k + 1);
  }, []);

  return {
    items,
    isLoading,
    isRefreshing,
    error,
    refresh,
  };
}

/**
 * Real-time subscription to a single Supabase item record by ID.
 */
export function useItemById(itemId: string | undefined) {
  const configured = isSupabaseConfigured();
  const [item, setItem] = useState<Item | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(configured && itemId));
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!configured || !itemId) {
      setItem(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    const unsubscribe = itemService.subscribeToItemById(
      itemId,
      (nextItem) => {
        setItem(nextItem);
        setIsLoading(false);
      },
      (err) => {
        setError(getItemErrorMessage(err));
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, [configured, itemId, reloadKey]);

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  return {
    item,
    isLoading,
    error,
    refresh,
  };
}
