import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Badge, Button, EmptyState, LoadingState, ScreenHeader } from '@/components';
import { ITEM_STATUS_META } from '@/constants/categories';
import { formatMessageTime } from '@/constants/dates';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { useAuth, useChatRoom, useItemById } from '@/hooks';
import {
  getChatErrorMessage,
  getOtherParticipantId,
  getOtherParticipantName,
} from '@/services/chatService';
import { ItemStatus, type ChatMessage } from '@/types';

export default function ChatRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const {
    conversation,
    messages,
    isLoading,
    error,
    isSending,
    isUpdatingPhone,
    isCompletingReturn,
    sendMessage,
    sharePhone,
    revokePhone,
    markItemReturned,
    refresh,
  } = useChatRoom(id, user?.uid);

  const { item: linkedItem } = useItemById(conversation?.itemId);
  const [draft, setDraft] = useState('');
  const listRef = useRef<FlatList<ChatMessage>>(null);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Private Chat" showBack />
        <LoadingState message="Opening private conversation..." />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Private Chat" showBack />
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="lock-closed-outline"
            title="Unable to open conversation"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!conversation || !user || !conversation.participantIds.includes(user.uid)) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Private Chat" showBack />
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="lock-closed-outline"
            title="Conversation unavailable"
            description="Only the two authorized participants of an accepted claim can access this private chat."
            actionLabel="Back to Messages"
            onActionPress={() => router.replace('/chat')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const otherId = getOtherParticipantId(conversation, user.uid);
  const otherName = getOtherParticipantName(conversation, user.uid);
  const isOwner = conversation.ownerId === user.uid;
  const mySharedPhone = conversation.sharedPhones[user.uid] ?? null;
  const otherSharedPhone = conversation.sharedPhones[otherId] ?? null;

  const currentItemStatus = linkedItem?.status ?? ItemStatus.CLAIM_PENDING;
  const statusMeta = ITEM_STATUS_META[currentItemStatus];
  const isItemReturned = currentItemStatus === ItemStatus.RETURNED;

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;

    setDraft('');
    try {
      await sendMessage(trimmed);
    } catch (err) {
      setDraft(trimmed);
      Alert.alert('Message Not Sent', getChatErrorMessage(err));
    }
  };

  const handlePhoneConsentAction = () => {
    if (isUpdatingPhone) return;

    if (mySharedPhone) {
      Alert.alert(
        'Stop Sharing Phone Number',
        `Hide your phone number from ${otherName} in this conversation?`,
        [
          { text: 'Keep Sharing', style: 'cancel' },
          {
            text: 'Stop Sharing',
            style: 'destructive',
            onPress: async () => {
              try {
                await revokePhone();
              } catch (err) {
                Alert.alert('Update Failed', getChatErrorMessage(err));
              }
            },
          },
        ],
      );
      return;
    }

    if (!user.phoneNumber) {
      Alert.alert(
        'No Phone Number in Profile',
        'Sharing a phone number is completely optional — you can arrange recovery right here in FindIt Chat. To share a phone number, add one privately in your Profile first.',
        [
          { text: 'Continue in Chat', style: 'cancel' },
          { text: 'Open Profile', onPress: () => router.push('/(tabs)/profile') },
        ],
      );
      return;
    }

    Alert.alert(
      'Share Phone Number?',
      `Share your private phone number (${user.phoneNumber}) with ${otherName} for this item recovery only? Other users will never see it, and you can stop sharing anytime.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Yes, Share Phone',
          onPress: async () => {
            try {
              await sharePhone(user.phoneNumber!);
            } catch (err) {
              Alert.alert('Could Not Share Phone', getChatErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  const handleCallOtherParticipant = () => {
    if (!otherSharedPhone) return;
    const sanitized = otherSharedPhone.replace(/[^\d+]/g, '');
    Linking.openURL(`tel:${sanitized}`).catch(() => {
      Alert.alert('Phone Number', `Call ${otherName} at ${otherSharedPhone}`);
    });
  };

  const handleMarkReturned = () => {
    Alert.alert(
      'Mark Item as Returned',
      `Confirm that "${conversation.itemTitle}" has been safely returned? This updates the listing status to RETURNED.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Returned',
          onPress: async () => {
            try {
              await markItemReturned();
              Alert.alert('Success', 'This item is now marked as RETURNED.');
            } catch (err) {
              Alert.alert('Update Failed', getChatErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title={otherName}
        subtitle={isOwner ? 'Claimant · Private Chat' : 'Item Publisher · Private Chat'}
        showBack
        rightAction={
          <Pressable
            onPress={handlePhoneConsentAction}
            disabled={isUpdatingPhone}
            style={[
              styles.phoneConsentBtn,
              mySharedPhone && styles.phoneConsentBtnActive,
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              mySharedPhone ? 'Stop sharing phone number' : 'Share phone number with consent'
            }
          >
            {isUpdatingPhone ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                <Ionicons
                  name={mySharedPhone ? 'call' : 'call-outline'}
                  size={16}
                  color={mySharedPhone ? Colors.successDark : Colors.primary}
                />
                <Text
                  style={[
                    styles.phoneConsentLabel,
                    mySharedPhone && styles.phoneConsentLabelActive,
                  ]}
                >
                  {mySharedPhone ? 'Shared' : 'Share #'}
                </Text>
              </>
            )}
          </Pressable>
        }
      />

      {/* Related Item Preview Banner (Navigates directly to Item Details) */}
      <View style={styles.itemPreviewContainer}>
        <Pressable
          onPress={() =>
            router.push({ pathname: '/item/[id]', params: { id: conversation.itemId } })
          }
          style={({ pressed }) => [styles.itemPreviewRow, pressed && styles.pressed]}
        >
          <View style={styles.itemThumb}>
            {conversation.itemImageUrl ? (
              <Image
                source={{ uri: conversation.itemImageUrl }}
                style={styles.itemThumbImg}
                contentFit="cover"
              />
            ) : (
              <Ionicons name="cube-outline" size={20} color={Colors.primary} />
            )}
          </View>
          <View style={styles.itemPreviewInfo}>
            <Text style={styles.itemPreviewTitle} numberOfLines={1}>
              {conversation.itemTitle}
            </Text>
            <View style={styles.itemPreviewSubRow}>
              <Text style={styles.itemPreviewLocation} numberOfLines={1}>
                {conversation.itemLocation}
              </Text>
              <Badge label={statusMeta.label} tone={statusMeta.tone} />
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.iconMuted} />
        </Pressable>

        {isOwner && !isItemReturned ? (
          <View style={styles.ownerReturnBar}>
            <Button
              title="Mark Item as Returned"
              icon="checkmark-done-outline"
              variant="success"
              size="sm"
              loading={isCompletingReturn}
              disabled={isCompletingReturn}
              fullWidth
              onPress={handleMarkReturned}
            />
          </View>
        ) : null}
      </View>

      {/* Consented Private Phone Contact Strip (Authorized Participants Only) */}
      {otherSharedPhone ? (
        <View style={styles.sharedPhoneCard}>
          <View style={styles.sharedPhoneLeft}>
            <Ionicons name="call" size={17} color={Colors.successDark} />
            <View style={styles.sharedPhoneTextGroup}>
              <Text style={styles.sharedPhoneLabel}>
                {otherName} shared their phone number
              </Text>
              <Text style={styles.sharedPhoneNumber}>{otherSharedPhone}</Text>
            </View>
          </View>
          <Button
            title="Call"
            icon="call-outline"
            variant="success"
            size="sm"
            onPress={handleCallOtherParticipant}
          />
        </View>
      ) : (
        <View style={styles.securityStrip}>
          <Ionicons name="shield-checkmark-outline" size={15} color={Colors.successDark} />
          <Text style={styles.securityStripText}>
            Private 1-to-1 chat · Phone numbers stay hidden unless explicitly shared
          </Text>
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const isMine = item.senderId === user.uid;
            return (
              <View style={[styles.bubbleRow, isMine ? styles.rowRight : styles.rowLeft]}>
                <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleOther]}>
                  <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>
                    {item.text}
                  </Text>
                  <View style={styles.bubbleMetaRow}>
                    <Text style={[styles.bubbleTime, isMine && styles.bubbleTimeMine]}>
                      {formatMessageTime(item.createdAt)}
                    </Text>
                    {isMine ? (
                      <Ionicons
                        name={item.readAt ? 'checkmark-done' : 'checkmark'}
                        size={13}
                        color={item.readAt ? '#93C5FD' : '#DBEAFE'}
                      />
                    ) : null}
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyMessagesWrap}>
              <EmptyState
                icon="chatbubble-ellipses-outline"
                title="Start the handoff conversation"
                description={`Send a message to ${otherName} to confirm a campus meeting time and place.`}
              />
            </View>
          }
        />

        <View style={styles.composerBar}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a private message..."
            placeholderTextColor={Colors.iconMuted}
            style={styles.composerInput}
            multiline
            maxLength={1000}
            editable={!isSending}
          />
          <Pressable
            onPress={handleSend}
            disabled={!draft.trim() || isSending}
            style={[
              styles.sendBtn,
              (!draft.trim() || isSending) && styles.sendBtnDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Send message"
          >
            {isSending ? (
              <ActivityIndicator size="small" color={Colors.textInverse} />
            ) : (
              <Ionicons name="send" size={18} color={Colors.textInverse} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    padding: Spacing.base,
    justifyContent: 'center',
  },
  phoneConsentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    height: 36,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    gap: 5,
  },
  phoneConsentBtnActive: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.successBorder,
  },
  phoneConsentLabel: {
    ...Typography.micro,
    color: Colors.primary,
  },
  phoneConsentLabelActive: {
    color: Colors.successDark,
  },
  itemPreviewContainer: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  itemPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
    gap: Spacing.md,
  },
  pressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemThumbImg: {
    width: '100%',
    height: '100%',
  },
  itemPreviewInfo: {
    flex: 1,
    gap: 3,
  },
  itemPreviewTitle: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
  },
  itemPreviewSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  itemPreviewLocation: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
  ownerReturnBar: {
    paddingHorizontal: Spacing.base,
    paddingBottom: 10,
  },
  sharedPhoneCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.successLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.successBorder,
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
    gap: Spacing.md,
  },
  sharedPhoneLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  sharedPhoneTextGroup: {
    flex: 1,
  },
  sharedPhoneLabel: {
    ...Typography.micro,
    color: Colors.successDark,
    fontWeight: '500',
  },
  sharedPhoneNumber: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
  },
  securityStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.successLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.successBorder,
    paddingHorizontal: Spacing.base,
    paddingVertical: 7,
  },
  securityStripText: {
    ...Typography.micro,
    color: Colors.successDark,
  },
  messagesList: {
    padding: Spacing.base,
    gap: Spacing.md,
    flexGrow: 1,
  },
  emptyMessagesWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
  },
  bubbleRow: {
    flexDirection: 'row',
  },
  rowRight: {
    justifyContent: 'flex-end',
  },
  rowLeft: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  bubbleMine: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
  bubbleTextMine: {
    color: Colors.textInverse,
  },
  bubbleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  bubbleTime: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '400',
  },
  bubbleTimeMine: {
    color: '#DBEAFE',
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.sm,
  },
  composerInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
});
