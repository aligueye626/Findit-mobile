import { getSupabaseClient } from '@/services/supabase/client';
import {
  ClaimStatus,
  ItemStatus,
  ItemType,
  type Claim,
  type Item,
} from '@/types';

export const CLAIMS_TABLE = 'claims';

interface ClaimRow {
  id: string;
  item_id: string;
  item_title: string;
  item_type: ItemType;
  item_location: string;
  item_image_url: string | null;
  claimant_id: string;
  claimant_name: string;
  owner_id: string;
  owner_name: string;
  initial_message: string;
  status: ClaimStatus;
  conversation_id: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const CLAIM_SELECT =
  'id, item_id, item_title, item_type, item_location, item_image_url, claimant_id, claimant_name, owner_id, owner_name, initial_message, status, conversation_id, created_at, updated_at';

function mapClaimRow(row: ClaimRow): Claim {
  return {
    id: row.id,
    itemId: row.item_id,
    itemTitle: row.item_title,
    itemType: row.item_type,
    itemLocation: row.item_location,
    itemImageUrl: row.item_image_url,
    claimantId: row.claimant_id,
    claimantName: row.claimant_name,
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    initialMessage: row.initial_message,
    status: row.status,
    conversationId: row.conversation_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getClaimErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  const lower = message.toLowerCase();

  if (code === '23505' || lower.includes('duplicate key')) {
    return 'You have already submitted a claim for this item.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Action blocked by security rules. You may only manage claims you are authorized for.';
  }

  return message || 'Unable to complete claim operation.';
}

export interface SubmitClaimParams {
  item: Item;
  claimantId: string;
  claimantName: string;
  initialMessage?: string;
}

export interface ClaimActionParams {
  claim: Claim;
  actorId: string;
}

/**
 * Claims workflow backed by PostgreSQL + RLS + atomic `SECURITY DEFINER` RPCs
 * (`accept_claim`, `reject_claim`, `complete_claim_return`) and server-side
 * notification triggers.
 */
export const claimService = {
  async submitClaim({
    item,
    claimantId,
    claimantName,
    initialMessage,
  }: SubmitClaimParams): Promise<Claim> {
    if (item.ownerId === claimantId) {
      throw new Error('You cannot submit a claim on your own item listing.');
    }

    if (item.status !== ItemStatus.ACTIVE && item.status !== ItemStatus.CLAIM_PENDING) {
      throw new Error('This item is no longer available for recovery claims.');
    }

    const trimmedMessage = (initialMessage ?? '').trim();

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(CLAIMS_TABLE)
      .insert({
        item_id: item.id,
        item_title: item.title,
        item_type: item.type,
        item_location: item.location,
        item_image_url: item.imageUrl,
        claimant_id: claimantId,
        claimant_name: claimantName.trim() || 'DAUST Student',
        owner_id: item.ownerId,
        owner_name: item.ownerName,
        initial_message: trimmedMessage,
        status: ClaimStatus.PENDING,
        conversation_id: null,
      })
      .select(CLAIM_SELECT)
      .single<ClaimRow>();

    if (error) throw error;
    return mapClaimRow(data);
  },

  async acceptClaim({ claim, actorId }: ClaimActionParams): Promise<string> {
    if (claim.ownerId !== actorId) {
      throw new Error('Only the item owner can accept a claim.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('accept_claim', {
      p_claim_id: claim.id,
    });

    if (error) throw error;
    return String(data);
  },

  async rejectClaim({ claim, actorId }: ClaimActionParams): Promise<void> {
    if (claim.ownerId !== actorId) {
      throw new Error('Only the item owner can reject a claim.');
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('reject_claim', {
      p_claim_id: claim.id,
    });
    if (error) throw error;
  },

  async completeClaimAndMarkReturned({ claim, actorId }: ClaimActionParams): Promise<void> {
    if (claim.ownerId !== actorId) {
      throw new Error('Only the item owner can mark this item as returned.');
    }
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('complete_claim_return', {
      p_claim_id: claim.id,
    });
    if (error) throw error;
  },

  subscribeToReceivedClaims(
    ownerId: string,
    onData: (claims: Claim[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchReceived = async () => {
      try {
        const { data, error } = await supabase
          .from(CLAIMS_TABLE)
          .select(CLAIM_SELECT)
          .eq('owner_id', ownerId)
          .order('created_at', { ascending: false })
          .returns<ClaimRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapClaimRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load received claims.'));
        }
      }
    };

    fetchReceived();

    const channel = supabase
      .channel(`claims-received-${ownerId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: CLAIMS_TABLE, filter: `owner_id=eq.${ownerId}` },
        () => {
          fetchReceived();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  subscribeToSubmittedClaims(
    claimantId: string,
    onData: (claims: Claim[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchSubmitted = async () => {
      try {
        const { data, error } = await supabase
          .from(CLAIMS_TABLE)
          .select(CLAIM_SELECT)
          .eq('claimant_id', claimantId)
          .order('created_at', { ascending: false })
          .returns<ClaimRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapClaimRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load submitted claims.'));
        }
      }
    };

    fetchSubmitted();

    const channel = supabase
      .channel(`claims-submitted-${claimantId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: CLAIMS_TABLE,
          filter: `claimant_id=eq.${claimantId}`,
        },
        () => {
          fetchSubmitted();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  subscribeToUserClaimForItem(
    itemId: string,
    claimantId: string,
    onData: (claim: Claim | null) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchClaim = async () => {
      try {
        const { data, error } = await supabase
          .from(CLAIMS_TABLE)
          .select(CLAIM_SELECT)
          .eq('item_id', itemId)
          .eq('claimant_id', claimantId)
          .maybeSingle<ClaimRow>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData(data ? mapClaimRow(data) : null);
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to check claim status.'));
        }
      }
    };

    fetchClaim();

    const channel = supabase
      .channel(`claim-item-${itemId}-${claimantId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: CLAIMS_TABLE, filter: `item_id=eq.${itemId}` },
        () => {
          fetchClaim();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },
};
