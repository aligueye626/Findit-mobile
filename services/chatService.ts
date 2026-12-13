import { getSupabaseClient } from '@/services/supabase/client';
import { ItemType, type ChatMessage, type Conversation } from '@/types';

export const CONVERSATIONS_TABLE = 'conversations';
export const MESSAGES_TABLE = 'messages';

interface ConversationRow {
  id: string;
  item_id: string;
  claim_id: string;
  owner_id: string;
  claimant_id: string;
  owner_name: string;
  claimant_name: string;
  item_title: string;
  item_type: ItemType;
  item_location: string;
  item_image_url: string | null;
  owner_shared_phone: string | null;
  claimant_shared_phone: string | null;
  owner_unread_count: number;
  claimant_unread_count: number;
  last_message: string;
  last_message_sender_id: string | null;
  last_message_at: string | null;
  created_at: string | null;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  text: string;
  created_at: string | null;
  read_at: string | null;
}

const CONVERSATION_SELECT =
  'id, item_id, claim_id, owner_id, claimant_id, owner_name, claimant_name, item_title, item_type, item_location, item_image_url, owner_shared_phone, claimant_shared_phone, owner_unread_count, claimant_unread_count, last_message, last_message_sender_id, last_message_at, created_at';

const MESSAGE_SELECT = 'id, conversation_id, sender_id, text, created_at, read_at';

function mapConversationRow(row: ConversationRow): Conversation {
  const sharedPhones: Record<string, string> = {};
  if (row.owner_shared_phone) {
    sharedPhones[row.owner_id] = row.owner_shared_phone;
  }
  if (row.claimant_shared_phone) {
    sharedPhones[row.claimant_id] = row.claimant_shared_phone;
  }

  return {
    id: row.id,
    itemId: row.item_id,
    itemTitle: row.item_title,
    itemType: row.item_type,
    itemLocation: row.item_location,
    itemImageUrl: row.item_image_url,
    claimId: row.claim_id,
    ownerId: row.owner_id,
    claimantId: row.claimant_id,
    participantIds: [row.owner_id, row.claimant_id],
    participantNames: {
      [row.owner_id]: row.owner_name,
      [row.claimant_id]: row.claimant_name,
    },
    sharedPhones,
    lastMessage: row.last_message,
    lastMessageSenderId: row.last_message_sender_id,
    lastMessageAt: row.last_message_at,
    unreadBy: {
      [row.owner_id]: row.owner_unread_count ?? 0,
      [row.claimant_id]: row.claimant_unread_count ?? 0,
    },
    createdAt: row.created_at,
  };
}

function mapMessageRow(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    senderId: row.sender_id,
    text: row.text,
    createdAt: row.created_at,
    readAt: row.read_at,
  };
}

export function getChatErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  const lower = message.toLowerCase();

  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Access denied. Only the two authorized participants can access this private conversation.';
  }
  return message || 'Unable to complete chat operation.';
}

export function getOtherParticipantId(
  conversation: Conversation,
  currentUserId: string,
): string {
  return conversation.participantIds.find((uid) => uid !== currentUserId) ?? '';
}

export function getOtherParticipantName(
  conversation: Conversation,
  currentUserId: string,
): string {
  const otherId = getOtherParticipantId(conversation, currentUserId);
  return conversation.participantNames[otherId] ?? 'DAUST Member';
}

export const chatService = {
  subscribeToUserConversations(
    userId: string,
    onData: (conversations: Conversation[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchConversations = async () => {
      try {
        const { data, error } = await supabase
          .from(CONVERSATIONS_TABLE)
          .select(CONVERSATION_SELECT)
          .or(`owner_id.eq.${userId},claimant_id.eq.${userId}`)
          .order('last_message_at', { ascending: false })
          .returns<ConversationRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapConversationRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load conversations.'));
        }
      }
    };

    fetchConversations();

    const channel = supabase
      .channel(`conversations-user-${userId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: CONVERSATIONS_TABLE },
        () => {
          fetchConversations();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  subscribeToConversation(
    conversationId: string,
    onData: (conversation: Conversation | null) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchOne = async () => {
      try {
        const { data, error } = await supabase
          .from(CONVERSATIONS_TABLE)
          .select(CONVERSATION_SELECT)
          .eq('id', conversationId)
          .maybeSingle<ConversationRow>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData(data ? mapConversationRow(data) : null);
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load conversation.'));
        }
      }
    };

    fetchOne();

    const channel = supabase
      .channel(`conversation-${conversationId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: CONVERSATIONS_TABLE,
          filter: `id=eq.${conversationId}`,
        },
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

  subscribeToMessages(
    conversationId: string,
    onData: (messages: ChatMessage[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchMessages = async () => {
      try {
        const { data, error } = await supabase
          .from(MESSAGES_TABLE)
          .select(MESSAGE_SELECT)
          .eq('conversation_id', conversationId)
          .order('created_at', { ascending: true })
          .returns<MessageRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapMessageRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load messages.'));
        }
      }
    };

    fetchMessages();

    const channel = supabase
      .channel(`messages-${conversationId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: MESSAGES_TABLE,
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          fetchMessages();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  async sendMessage(params: {
    conversation: Conversation;
    senderId: string;
    text: string;
  }): Promise<void> {
    const { conversation, senderId, text } = params;
    if (!conversation.participantIds.includes(senderId)) {
      throw new Error('Only authorized participants can send messages in this conversation.');
    }

    const trimmed = text.trim();
    if (!trimmed) return;

    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('send_chat_message', {
      p_conversation_id: conversation.id,
      p_text: trimmed,
    });
    if (error) throw error;
  },

  async markConversationRead(params: {
    conversationId: string;
    userId: string;
    unreadIncomingMessageIds: string[];
  }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('mark_conversation_read', {
      p_conversation_id: params.conversationId,
    });
    if (error) throw error;
  },

  async sharePhoneInConversation(params: {
    conversation: Conversation;
    userId: string;
    phoneNumber: string;
  }): Promise<void> {
    const { conversation, userId, phoneNumber } = params;
    if (!conversation.participantIds.includes(userId)) {
      throw new Error('Only authorized participants can share contact details here.');
    }

    const trimmedPhone = phoneNumber.trim();
    if (!trimmedPhone) {
      throw new Error('Add a phone number in your Profile first before sharing it.');
    }

    const column =
      userId === conversation.ownerId ? 'owner_shared_phone' : 'claimant_shared_phone';
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(CONVERSATIONS_TABLE)
      .update({ [column]: trimmedPhone })
      .eq('id', conversation.id);

    if (error) throw error;
  },

  async revokePhoneInConversation(params: {
    conversation: Conversation;
    userId: string;
  }): Promise<void> {
    const { conversation, userId } = params;
    if (!conversation.participantIds.includes(userId)) {
      throw new Error('Only authorized participants can update contact sharing here.');
    }

    const column =
      userId === conversation.ownerId ? 'owner_shared_phone' : 'claimant_shared_phone';
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(CONVERSATIONS_TABLE)
      .update({ [column]: null })
      .eq('id', conversation.id);

    if (error) throw error;
  },

  async markItemReturnedFromConversation(params: {
    conversation: Conversation;
    actorId: string;
  }): Promise<void> {
    if (params.conversation.ownerId !== params.actorId) {
      throw new Error('Only the item owner can mark this item as returned.');
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('complete_claim_return', {
      p_claim_id: params.conversation.claimId,
    });
    if (error) throw error;
  },
};
