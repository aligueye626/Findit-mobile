import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chatService, getChatErrorMessage } from '@/services/chatService';
import { isSupabaseConfigured } from '@/services/supabase/client';
import type { ChatMessage, Conversation } from '@/types';

/**
 * Subscribes to the signed-in user's private 1-to-1 recovery conversations
 * and computes the total unread message count across all conversations.
 */
export function useChat(userId: string | undefined) {
  const configured = isSupabaseConfigured();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(configured && userId));
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!configured || !userId) {
      setConversations([]);
      setIsLoading(false);
      return;
    }

    setError(null);
    setIsLoading(true);

    const unsubscribe = chatService.subscribeToUserConversations(
      userId,
      (list) => {
        setConversations(list);
        setIsLoading(false);
      },
      (err) => {
        setError(getChatErrorMessage(err));
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, [configured, userId, reloadKey]);

  const totalUnreadCount = useMemo(() => {
    if (!userId) return 0;
    return conversations.reduce((sum, conv) => sum + (conv.unreadBy[userId] ?? 0), 0);
  }, [conversations, userId]);

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  return {
    conversations,
    totalUnreadCount,
    isLoading,
    error,
    refresh,
  };
}

/**
 * Subscribes to a single authorized private conversation + its real-time messages,
 * handles automatic read receipts, message sending, explicit consent-based phone sharing,
 * and owner item-return completion.
 */
export function useChatRoom(
  conversationId: string | undefined,
  userId: string | undefined,
) {
  const configured = isSupabaseConfigured();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingConv, setLoadingConv] = useState<boolean>(
    Boolean(configured && conversationId && userId),
  );
  const [loadingMsgs, setLoadingMsgs] = useState<boolean>(
    Boolean(configured && conversationId && userId),
  );
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isUpdatingPhone, setIsUpdatingPhone] = useState(false);
  const [isCompletingReturn, setIsCompletingReturn] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const markingReadRef = useRef(false);

  useEffect(() => {
    if (!configured || !conversationId || !userId) {
      setConversation(null);
      setMessages([]);
      setLoadingConv(false);
      setLoadingMsgs(false);
      return;
    }

    setError(null);
    setLoadingConv(true);
    setLoadingMsgs(true);

    const unsubConv = chatService.subscribeToConversation(
      conversationId,
      (conv) => {
        setConversation(conv);
        setLoadingConv(false);
      },
      (err) => {
        setError(getChatErrorMessage(err));
        setLoadingConv(false);
      },
    );

    const unsubMsgs = chatService.subscribeToMessages(
      conversationId,
      (list) => {
        setMessages(list);
        setLoadingMsgs(false);
      },
      (err) => {
        setError(getChatErrorMessage(err));
        setLoadingMsgs(false);
      },
    );

    return () => {
      unsubConv();
      unsubMsgs();
    };
  }, [configured, conversationId, userId, reloadKey]);

  // Automatically clear unread counter and stamp readAt on incoming messages when open
  useEffect(() => {
    if (!conversation || !userId || markingReadRef.current) return;

    const myUnreadCount = conversation.unreadBy[userId] ?? 0;
    const unreadIncomingIds = messages
      .filter((m) => m.senderId !== userId && !m.readAt)
      .map((m) => m.id);

    if (myUnreadCount === 0 && unreadIncomingIds.length === 0) {
      return;
    }

    markingReadRef.current = true;
    chatService
      .markConversationRead({
        conversationId: conversation.id,
        userId,
        unreadIncomingMessageIds: unreadIncomingIds,
      })
      .catch(() => {
        // Non-fatal read receipt failure
      })
      .finally(() => {
        markingReadRef.current = false;
      });
  }, [conversation, messages, userId]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!conversation || !userId) return;
      setIsSending(true);
      try {
        await chatService.sendMessage({
          conversation,
          senderId: userId,
          text,
        });
      } finally {
        setIsSending(false);
      }
    },
    [conversation, userId],
  );

  const sharePhone = useCallback(
    async (phoneNumber: string) => {
      if (!conversation || !userId) return;
      setIsUpdatingPhone(true);
      try {
        await chatService.sharePhoneInConversation({
          conversation,
          userId,
          phoneNumber,
        });
      } finally {
        setIsUpdatingPhone(false);
      }
    },
    [conversation, userId],
  );

  const revokePhone = useCallback(async () => {
    if (!conversation || !userId) return;
    setIsUpdatingPhone(true);
    try {
      await chatService.revokePhoneInConversation({
        conversation,
        userId,
      });
    } finally {
      setIsUpdatingPhone(false);
    }
  }, [conversation, userId]);

  const markItemReturned = useCallback(async () => {
    if (!conversation || !userId) return;
    setIsCompletingReturn(true);
    try {
      await chatService.markItemReturnedFromConversation({
        conversation,
        actorId: userId,
      });
    } finally {
      setIsCompletingReturn(false);
    }
  }, [conversation, userId]);

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  return {
    conversation,
    messages,
    isLoading: loadingConv || loadingMsgs,
    error,
    isSending,
    isUpdatingPhone,
    isCompletingReturn,
    sendMessage,
    sharePhone,
    revokePhone,
    markItemReturned,
    refresh,
  };
}
