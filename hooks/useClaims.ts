import { useCallback, useEffect, useMemo, useState } from 'react';
import { claimService, getClaimErrorMessage } from '@/services/claimService';
import { isSupabaseConfigured } from '@/services/supabase/client';
import { ClaimStatus, type Claim, type Item } from '@/types';

/**
 * Manages real-time Received Claims (as item owner) and Submitted Claims (as claimant),
 * plus owner claim lifecycle actions (accept, reject, mark returned).
 */
export function useClaims(userId: string | undefined) {
  const configured = isSupabaseConfigured();
  const [receivedClaims, setReceivedClaims] = useState<Claim[]>([]);
  const [submittedClaims, setSubmittedClaims] = useState<Claim[]>([]);
  const [loadingReceived, setLoadingReceived] = useState<boolean>(Boolean(configured && userId));
  const [loadingSubmitted, setLoadingSubmitted] = useState<boolean>(Boolean(configured && userId));
  const [error, setError] = useState<string | null>(null);
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!configured || !userId) {
      setReceivedClaims([]);
      setSubmittedClaims([]);
      setLoadingReceived(false);
      setLoadingSubmitted(false);
      return;
    }

    setError(null);
    setLoadingReceived(true);
    setLoadingSubmitted(true);

    const unsubReceived = claimService.subscribeToReceivedClaims(
      userId,
      (claims) => {
        setReceivedClaims(claims);
        setLoadingReceived(false);
      },
      (err) => {
        setError(getClaimErrorMessage(err));
        setLoadingReceived(false);
      },
    );

    const unsubSubmitted = claimService.subscribeToSubmittedClaims(
      userId,
      (claims) => {
        setSubmittedClaims(claims);
        setLoadingSubmitted(false);
      },
      (err) => {
        setError(getClaimErrorMessage(err));
        setLoadingSubmitted(false);
      },
    );

    return () => {
      unsubReceived();
      unsubSubmitted();
    };
  }, [configured, userId, reloadKey]);

  const pendingReceivedCount = useMemo(
    () => receivedClaims.filter((c) => c.status === ClaimStatus.PENDING).length,
    [receivedClaims],
  );

  const acceptClaim = useCallback(
    async (claim: Claim): Promise<string> => {
      if (!userId) throw new Error('You must be signed in.');
      setBusyClaimId(claim.id);
      try {
        return await claimService.acceptClaim({ claim, actorId: userId });
      } finally {
        setBusyClaimId(null);
      }
    },
    [userId],
  );

  const rejectClaim = useCallback(
    async (claim: Claim): Promise<void> => {
      if (!userId) throw new Error('You must be signed in.');
      setBusyClaimId(claim.id);
      try {
        await claimService.rejectClaim({ claim, actorId: userId });
      } finally {
        setBusyClaimId(null);
      }
    },
    [userId],
  );

  const completeClaim = useCallback(
    async (claim: Claim): Promise<void> => {
      if (!userId) throw new Error('You must be signed in.');
      setBusyClaimId(claim.id);
      try {
        await claimService.completeClaimAndMarkReturned({ claim, actorId: userId });
      } finally {
        setBusyClaimId(null);
      }
    },
    [userId],
  );

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  return {
    receivedClaims,
    submittedClaims,
    pendingReceivedCount,
    isLoading: loadingReceived || loadingSubmitted,
    error,
    busyClaimId,
    acceptClaim,
    rejectClaim,
    completeClaim,
    refresh,
  };
}

/**
 * Watches the signed-in user's claim status for a specific item and exposes `submitClaim`.
 */
export function useItemClaim(itemId: string | undefined, userId: string | undefined) {
  const configured = isSupabaseConfigured();
  const [existingClaim, setExistingClaim] = useState<Claim | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(configured && itemId && userId));
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!configured || !itemId || !userId) {
      setExistingClaim(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const unsub = claimService.subscribeToUserClaimForItem(
      itemId,
      userId,
      (claim) => {
        setExistingClaim(claim);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
      },
    );

    return unsub;
  }, [configured, itemId, userId]);

  const submitClaim = useCallback(
    async (params: {
      item: Item;
      claimantName: string;
      initialMessage?: string;
    }): Promise<Claim> => {
      if (!userId) throw new Error('You must be signed in to submit a claim.');
      setIsSubmitting(true);
      try {
        return await claimService.submitClaim({
          item: params.item,
          claimantId: userId,
          claimantName: params.claimantName,
          initialMessage: params.initialMessage ?? '',
        });
      } finally {
        setIsSubmitting(false);
      }
    },
    [userId],
  );

  return {
    existingClaim,
    isLoading,
    isSubmitting,
    submitClaim,
  };
}
