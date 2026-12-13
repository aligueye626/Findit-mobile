import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState, LoadingState, ScreenHeader } from '@/components';
import { formatPublishedDate } from '@/constants/dates';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useNotifications } from '@/hooks';
import type { AppNotification } from '@/types';

function getNotificationIcon(type: AppNotification['type']): {
  name: keyof typeof Ionicons.glyphMap;
  bg: string;
  color: string;
} {
  switch (type) {
    case 'claim_accepted':
    case 'claim_completed':
      return { name: 'checkmark-circle', bg: Colors.successLight, color: Colors.successDark };
    case 'claim_received':
      return { name: 'hand-left', bg: Colors.warningLight, color: Colors.warningDark };
    case 'claim_rejected':
      return { name: 'close-circle', bg: Colors.dangerLight, color: Colors.dangerDark };
    case 'new_message':
      return { name: 'chatbubble-ellipses', bg: Colors.primaryLight, color: Colors.primary };
    default:
      return { name: 'notifications', bg: Colors.primaryLight, color: Colors.primary };
  }
}

export default function NotificationsScreen() {
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    pushStatus,
    pushStatusMessage,
    canAskPushPermissionAgain,
    markAsRead,
    markAllAsRead,
    refresh,
    requestPushRegistration,
  } = useNotifications();

  const handleOpenNotification = (notification: AppNotification) => {
    if (!notification.isRead) {
      markAsRead(notification.id);
    }

    if (notification.relatedConversationId) {
      router.push({
        pathname: '/chat/[id]',
        params: { id: notification.relatedConversationId },
      });
    } else if (notification.relatedClaimId) {
      router.push('/claims');
    } else if (notification.relatedItemId) {
      router.push({
        pathname: '/item/[id]',
        params: { id: notification.relatedItemId },
      });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
        showBack
        rightAction={
          unreadCount > 0 ? (
            <Pressable onPress={markAllAsRead} hitSlop={8}>
              <Text style={styles.markAllText}>Mark all read</Text>
            </Pressable>
          ) : undefined
        }
      />

      {pushStatus === 'denied' || pushStatus === 'requires_dev_build' ? (
        <View style={styles.pushBanner}>
          <Ionicons
            name={pushStatus === 'denied' ? 'notifications-off-outline' : 'phone-portrait-outline'}
            size={18}
            color={Colors.warningDark}
          />
          <Text style={styles.pushBannerText}>
            {pushStatus === 'denied'
              ? pushStatusMessage ||
                'Remote push notifications are currently disabled for FindIt.'
              : pushStatusMessage ||
                'Remote push notifications require a physical device running an EAS Development Build.'}
          </Text>
          {pushStatus === 'denied' ? (
            <Pressable onPress={requestPushRegistration} hitSlop={8}>
              <Text style={styles.pushEnableText}>
                {canAskPushPermissionAgain ? 'Enable' : 'Settings'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {isLoading ? (
        <LoadingState message="Loading notifications..." />
      ) : error ? (
        <View style={styles.padded}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load notifications"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const iconMeta = getNotificationIcon(item.type);
            return (
              <Pressable
                onPress={() => handleOpenNotification(item)}
                style={({ pressed }) => [
                  styles.card,
                  Shadows.sm,
                  !item.isRead && styles.unreadCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: iconMeta.bg }]}>
                  <Ionicons name={iconMeta.name} size={20} color={iconMeta.color} />
                </View>
                <View style={styles.bodyBlock}>
                  <View style={styles.titleRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.timeText}>
                      {formatPublishedDate(item.createdAt)}
                    </Text>
                  </View>
                  <Text style={styles.cardBody}>{item.body}</Text>
                </View>
                {!item.isRead ? <View style={styles.unreadDot} /> : null}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="notifications-off-outline"
              title="No notifications yet"
              description="Claim requests, approvals, and item return confirmations will appear here."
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
  pushBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.warningLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.warningBorder,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  pushBannerText: {
    ...Typography.caption,
    color: Colors.warningDark,
    flex: 1,
  },
  pushEnableText: {
    ...Typography.captionSemibold,
    color: Colors.primary,
  },
  markAllText: {
    ...Typography.captionSemibold,
    color: Colors.primary,
  },
  listContent: {
    padding: Spacing.base,
    gap: Spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  unreadCard: {
    borderColor: Colors.primaryBorder,
    backgroundColor: '#FAFCFF',
  },
  pressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyBlock: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardTitle: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
    flex: 1,
  },
  timeText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  cardBody: {
    ...Typography.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    marginTop: 6,
  },
});
