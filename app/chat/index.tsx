import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { EmptyState, LoadingState, ScreenHeader } from '@/components';
import { formatPublishedDate } from '@/constants/dates';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth, useChat } from '@/hooks';
import { getOtherParticipantName } from '@/services/chatService';

export default function ChatListScreen() {
  const { user } = useAuth();
  const { conversations, totalUnreadCount, isLoading, error, refresh } = useChat(user?.uid);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Private Messages"
        subtitle={
          totalUnreadCount > 0
            ? `${totalUnreadCount} unread · Authorized participants only`
            : 'Accessible only to authorized participants'
        }
        showBack
      />

      <View style={styles.privacyBanner}>
        <Ionicons name="lock-closed" size={16} color={Colors.primary} />
        <Text style={styles.privacyBannerText}>
          Private recovery chats are linked strictly to an accepted item claim. Unrelated users cannot view or join.
        </Text>
      </View>

      {isLoading ? (
        <LoadingState message="Loading private conversations..." />
      ) : error ? (
        <View style={styles.padded}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load messages"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const currentUid = user?.uid ?? '';
            const otherName = getOtherParticipantName(item, currentUid);
            const unreadCount = item.unreadBy[currentUid] ?? 0;
            const isUnread = unreadCount > 0;
            const initials = otherName
              .split(' ')
              .filter(Boolean)
              .map((p) => p[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/chat/[id]', params: { id: item.id } })
                }
                style={({ pressed }) => [
                  styles.roomCard,
                  Shadows.sm,
                  isUnread && styles.roomCardUnread,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.avatar}>
                  {item.itemImageUrl ? (
                    <Image
                      source={{ uri: item.itemImageUrl }}
                      style={styles.avatarImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={styles.avatarText}>{initials || 'DM'}</Text>
                  )}
                </View>

                <View style={styles.roomBody}>
                  <View style={styles.roomTopRow}>
                    <Text style={styles.participantName} numberOfLines={1}>
                      {otherName}
                    </Text>
                    <Text style={[styles.timeText, isUnread && styles.timeTextUnread]}>
                      {formatPublishedDate(item.lastMessageAt)}
                    </Text>
                  </View>

                  <Text style={styles.itemRef} numberOfLines={1}>
                    Re: {item.itemTitle}
                  </Text>

                  <View style={styles.roomBottomRow}>
                    <Text
                      style={[styles.lastMessage, isUnread && styles.lastMessageUnread]}
                      numberOfLines={1}
                    >
                      {item.lastMessage || 'Conversation opened'}
                    </Text>
                    {isUnread ? (
                      <View style={styles.unreadPill}>
                        <Text style={styles.unreadPillText}>
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="chatbubbles-outline"
              title="No private chats yet"
              description="A private 1-to-1 chat opens automatically when an item owner accepts a recovery claim."
              actionLabel="View Claims"
              onActionPress={() => router.push('/claims')}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  padded: {
    padding: Spacing.base,
  },
  privacyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.primaryLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.primaryBorder,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  privacyBannerText: {
    ...Typography.caption,
    color: Colors.primaryDark,
    flex: 1,
  },
  listContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  roomCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  roomCardUnread: {
    borderColor: Colors.primaryBorder,
    backgroundColor: '#FAFCFF',
  },
  pressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    ...Typography.bodySemibold,
    color: Colors.primary,
  },
  roomBody: {
    flex: 1,
    gap: 3,
  },
  roomTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  participantName: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
    flex: 1,
  },
  timeText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  timeTextUnread: {
    color: Colors.primary,
    fontWeight: '700',
  },
  itemRef: {
    ...Typography.micro,
    color: Colors.primary,
  },
  roomBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  lastMessage: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  lastMessageUnread: {
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  unreadPill: {
    minWidth: 20,
    height: 20,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textInverse,
  },
});
