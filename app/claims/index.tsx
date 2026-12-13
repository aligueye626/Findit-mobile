import { useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Badge, Button, EmptyState, LoadingState, ScreenHeader } from '@/components';
import { formatPublishedDate } from '@/constants/dates';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth, useClaims } from '@/hooks';
import { getClaimErrorMessage } from '@/services/claimService';
import { ClaimStatus, type Claim } from '@/types';

function getClaimBadge(status: ClaimStatus) {
  switch (status) {
    case ClaimStatus.ACCEPTED:
      return { label: 'Accepted', tone: 'primary' as const, icon: 'checkmark-circle-outline' as const };
    case ClaimStatus.COMPLETED:
      return { label: 'Returned', tone: 'success' as const, icon: 'checkmark-done-circle-outline' as const };
    case ClaimStatus.REJECTED:
      return { label: 'Rejected', tone: 'danger' as const, icon: 'close-circle-outline' as const };
    default:
      return { label: 'Pending Review', tone: 'warning' as const, icon: 'hourglass-outline' as const };
  }
}

export default function ClaimsScreen() {
  const { user } = useAuth();
  const {
    receivedClaims,
    submittedClaims,
    pendingReceivedCount,
    isLoading,
    error,
    busyClaimId,
    acceptClaim,
    rejectClaim,
    completeClaim,
    refresh,
  } = useClaims(user?.uid);

  const [activeTab, setActiveTab] = useState<'received' | 'submitted'>('received');
  const activeList = activeTab === 'received' ? receivedClaims : submittedClaims;

  const handleAccept = async (claim: Claim) => {
    try {
      const conversationId = await acceptClaim(claim);
      Alert.alert(
        'Claim Accepted',
        'A private chat has been opened so you can coordinate a safe handoff on campus.',
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Open Private Chat',
            onPress: () =>
              router.push({ pathname: '/chat/[id]', params: { id: conversationId } }),
          },
        ],
      );
    } catch (err) {
      Alert.alert('Could Not Accept Claim', getClaimErrorMessage(err));
    }
  };

  const handleReject = (claim: Claim) => {
    Alert.alert(
      'Reject Claim Request',
      `Are you sure you want to reject ${claim.claimantName}'s claim for "${claim.itemTitle}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              await rejectClaim(claim);
            } catch (err) {
              Alert.alert('Could Not Reject Claim', getClaimErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  const handleComplete = (claim: Claim) => {
    Alert.alert(
      'Confirm Item Returned',
      `Mark "${claim.itemTitle}" as RETURNED and complete this recovery?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Returned',
          onPress: async () => {
            try {
              await completeClaim(claim);
              Alert.alert('Item Returned', 'This listing has been updated to RETURNED.');
            } catch (err) {
              Alert.alert('Update Failed', getClaimErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Claims & Recoveries"
        subtitle="Verify ownership and start private chats"
        showBack
      />

      {/* Segmented Switcher: Received vs My Submitted Claims */}
      <View style={styles.tabWrap}>
        <View style={styles.segmentedControl}>
          <Pressable
            onPress={() => setActiveTab('received')}
            style={[styles.segment, activeTab === 'received' && styles.segmentActive]}
          >
            <Text
              style={[styles.segmentText, activeTab === 'received' && styles.segmentTextActive]}
            >
              Received{pendingReceivedCount > 0 ? ` (${pendingReceivedCount})` : ''}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab('submitted')}
            style={[styles.segment, activeTab === 'submitted' && styles.segmentActive]}
          >
            <Text
              style={[styles.segmentText, activeTab === 'submitted' && styles.segmentTextActive]}
            >
              My Requests ({submittedClaims.length})
            </Text>
          </Pressable>
        </View>
      </View>

      {isLoading ? (
        <LoadingState message="Loading recovery claims..." />
      ) : error ? (
        <View style={styles.padded}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load claims"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      ) : (
        <FlatList
          data={activeList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const statusMeta = getClaimBadge(item.status);
            const isBusy = busyClaimId === item.id;
            const isOwnerView = activeTab === 'received';

            return (
              <View style={[styles.card, Shadows.sm]}>
                <View style={styles.topRow}>
                  <Badge
                    label={statusMeta.label}
                    tone={statusMeta.tone}
                    icon={statusMeta.icon}
                    size="md"
                  />
                  <Text style={styles.timeText}>{formatPublishedDate(item.createdAt)}</Text>
                </View>

                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/item/[id]', params: { id: item.itemId } })
                  }
                  style={styles.itemPreviewRow}
                >
                  <View style={styles.itemThumb}>
                    {item.itemImageUrl ? (
                      <Image
                        source={{ uri: item.itemImageUrl }}
                        style={styles.itemThumbImg}
                        contentFit="cover"
                      />
                    ) : (
                      <Ionicons name="cube-outline" size={20} color={Colors.primary} />
                    )}
                  </View>
                  <View style={styles.itemPreviewText}>
                    <Text style={styles.itemTitle} numberOfLines={2}>
                      {item.itemTitle}
                    </Text>
                    <View style={styles.metaRow}>
                      <Ionicons name="location-outline" size={13} color={Colors.textMuted} />
                      <Text style={styles.metaText} numberOfLines={1}>
                        {item.itemLocation}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={Colors.iconMuted} />
                </Pressable>

                <View style={styles.verificationBox}>
                  <Text style={styles.verificationLabel}>
                    {isOwnerView
                      ? `Claimant: ${item.claimantName}`
                      : `Publisher: ${item.ownerName}`}
                  </Text>
                  {item.initialMessage.trim().length > 0 ? (
                    <Text style={styles.verificationText}>{item.initialMessage}</Text>
                  ) : null}
                </View>

                {/* Owner Actions (Received Tab) */}
                {isOwnerView && item.status === ClaimStatus.PENDING ? (
                  <View style={styles.actionsRow}>
                    <Button
                      title="Reject"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      style={styles.actionBtn}
                      onPress={() => handleReject(item)}
                    />
                    <Button
                      title="Accept & Chat"
                      icon="checkmark-outline"
                      variant="primary"
                      size="sm"
                      loading={isBusy}
                      disabled={isBusy}
                      style={styles.actionBtn}
                      onPress={() => handleAccept(item)}
                    />
                  </View>
                ) : null}

                {isOwnerView && item.status === ClaimStatus.ACCEPTED ? (
                  <View style={styles.actionsRow}>
                    {item.conversationId ? (
                      <Button
                        title="Private Chat"
                        icon="chatbubble-outline"
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        style={styles.actionBtn}
                        onPress={() =>
                          router.push({
                            pathname: '/chat/[id]',
                            params: { id: item.conversationId! },
                          })
                        }
                      />
                    ) : null}
                    <Button
                      title="Mark Returned"
                      icon="checkmark-done-outline"
                      variant="success"
                      size="sm"
                      loading={isBusy}
                      disabled={isBusy}
                      style={styles.actionBtn}
                      onPress={() => handleComplete(item)}
                    />
                  </View>
                ) : null}

                {/* Claimant Actions (My Requests Tab) */}
                {!isOwnerView &&
                item.status === ClaimStatus.ACCEPTED &&
                item.conversationId ? (
                  <Button
                    title="Open Private Chat"
                    icon="chatbubbles-outline"
                    variant="primary"
                    size="sm"
                    fullWidth
                    onPress={() =>
                      router.push({
                        pathname: '/chat/[id]',
                        params: { id: item.conversationId! },
                      })
                    }
                  />
                ) : null}

                {!isOwnerView && item.status === ClaimStatus.PENDING ? (
                  <Text style={styles.helperNote}>
                    Waiting for {item.ownerName} to review your verification message.
                  </Text>
                ) : null}
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="hand-left-outline"
              title={
                activeTab === 'received'
                  ? 'No incoming claim requests'
                  : 'No submitted claims yet'
              }
              description={
                activeTab === 'received'
                  ? 'When a student claims an item you posted, you can review and approve it here.'
                  : 'Open any found listing on campus and tap "I think this is mine" to start a recovery request.'
              }
              actionLabel={activeTab === 'submitted' ? 'Browse Listings' : undefined}
              onActionPress={
                activeTab === 'submitted'
                  ? () => router.replace('/(tabs)/search')
                  : undefined
              }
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
  tabWrap: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: 4,
  },
  segment: {
    flex: 1,
    height: 38,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: Colors.surface,
  },
  segmentText: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    ...Typography.captionSemibold,
    color: Colors.primary,
  },
  padded: {
    padding: Spacing.base,
  },
  listContent: {
    padding: Spacing.base,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.base,
    gap: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  itemPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  itemThumb: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemThumbImg: {
    width: '100%',
    height: '100%',
  },
  itemPreviewText: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  verificationBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: 4,
  },
  verificationLabel: {
    ...Typography.micro,
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  verificationText: {
    ...Typography.caption,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  helperNote: {
    ...Typography.caption,
    color: Colors.textMuted,
    fontStyle: 'italic',
  },
});
