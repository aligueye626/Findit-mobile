import { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, EmptyState, ItemCard, LoadingState } from '@/components';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth, useChat, useClaims, useUserItems } from '@/hooks';
import { getItemErrorMessage, itemService } from '@/services/itemService';
import { ItemStatus, ItemType, type Item } from '@/types';

export default function MyItemsScreen() {
  const { user, isAdmin } = useAuth();
  const { items: userItems, isLoading, isRefreshing, error, refresh } = useUserItems(user?.uid);
  const { pendingReceivedCount } = useClaims(user?.uid);
  const { totalUnreadCount } = useChat(user?.uid);
  const [filterType, setFilterType] = useState<ItemType | 'ALL'>('ALL');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    if (filterType === 'ALL') return userItems;
    return userItems.filter((item) => item.type === filterType);
  }, [userItems, filterType]);

  const activeCount = userItems.filter((i) => i.status === ItemStatus.ACTIVE).length;
  const pendingCount = userItems.filter((i) => i.status === ItemStatus.CLAIM_PENDING).length;
  const returnedCount = userItems.filter((i) => i.status === ItemStatus.RETURNED).length;

  const handleOpenItem = (item: Item) => {
    router.push({ pathname: '/item/[id]', params: { id: item.id } });
  };

  const handleEditItem = (item: Item) => {
    router.push({ pathname: '/item/edit/[id]', params: { id: item.id } });
  };

  const handleDeleteItem = (item: Item) => {
    if (!user) return;
    if (deletingId === item.id) return;

    Alert.alert(
      'Delete Publication',
      `Are you sure you want to delete "${item.title}"? Its uploaded photo will also be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeletingId(item.id);
            try {
              await itemService.deleteItem({
                item,
                requesterId: user.uid,
                isAdmin,
              });
            } catch (err) {
              Alert.alert('Delete Failed', getItemErrorMessage(err));
            } finally {
              setDeletingId(null);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={refresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.title}>My Items</Text>
            <Text style={styles.subtitle}>Manage your lost & found publications</Text>
          </View>
          <Button
            title="New Post"
            icon="add"
            size="sm"
            onPress={() => router.push('/item/create')}
          />
        </View>

        {/* Stats Strip */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, Shadows.sm]}>
            <Text style={[styles.statNumber, { color: Colors.primary }]}>{activeCount}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={[styles.statCard, Shadows.sm]}>
            <Text style={[styles.statNumber, { color: Colors.warningDark }]}>{pendingCount}</Text>
            <Text style={styles.statLabel}>Claim Pending</Text>
          </View>
          <View style={[styles.statCard, Shadows.sm]}>
            <Text style={[styles.statNumber, { color: Colors.successDark }]}>{returnedCount}</Text>
            <Text style={styles.statLabel}>Returned</Text>
          </View>
        </View>

        {/* Quick Links to Claims & Private Chats */}
        <View style={styles.quickLinksRow}>
          <Pressable
            onPress={() => router.push('/claims')}
            style={({ pressed }) => [styles.quickLinkCard, Shadows.sm, pressed && styles.pressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: Colors.primaryLight }]}>
              <Ionicons name="hand-left-outline" size={20} color={Colors.primary} />
            </View>
            <View style={styles.quickTextGroup}>
              <Text style={styles.quickTitle}>Claims</Text>
              <Text style={styles.quickMeta}>
                {pendingReceivedCount > 0 ? `${pendingReceivedCount} pending` : 'Manage claims'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.iconMuted} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/chat')}
            style={({ pressed }) => [styles.quickLinkCard, Shadows.sm, pressed && styles.pressed]}
          >
            <View style={[styles.quickIcon, { backgroundColor: Colors.successLight }]}>
              <Ionicons name="chatbubbles-outline" size={20} color={Colors.successDark} />
            </View>
            <View style={styles.quickTextGroup}>
              <Text style={styles.quickTitle}>Chats</Text>
              <Text style={styles.quickMeta}>
                {totalUnreadCount > 0 ? `${totalUnreadCount} unread` : 'Private'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.iconMuted} />
          </Pressable>
        </View>

        {/* Filter Tabs: All / My Lost Items / My Found Items */}
        <View style={styles.filterBar}>
          {(
            [
              { value: 'ALL', label: 'All Posts' },
              { value: ItemType.LOST, label: 'My Lost Items' },
              { value: ItemType.FOUND, label: 'My Found Items' },
            ] as const
          ).map((tab) => {
            const active = filterType === tab.value;
            return (
              <Pressable
                key={tab.value}
                onPress={() => setFilterType(tab.value)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Listings */}
        <View style={styles.listSection}>
          {isLoading ? (
            <LoadingState message="Loading your publications..." />
          ) : error ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Unable to load your items"
              description={error}
              actionLabel="Try Again"
              onActionPress={refresh}
            />
          ) : visibleItems.length > 0 ? (
            visibleItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                onPress={handleOpenItem}
                showStatus={false}
                onEditPress={handleEditItem}
                onDeletePress={handleDeleteItem}
              />
            ))
          ) : (
            <EmptyState
              icon="albums-outline"
              title={
                filterType === ItemType.LOST
                  ? 'No lost items posted'
                  : filterType === ItemType.FOUND
                    ? 'No found items posted'
                    : 'You have not posted any items yet'
              }
              description="Report a lost belonging or publish an item you found on campus to help a fellow DAUST student."
              actionLabel="Create Listing"
              onActionPress={() =>
                router.push({
                  pathname: '/item/create',
                  params: filterType === 'ALL' ? {} : { type: filterType },
                })
              }
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
    gap: Spacing.base,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headerTextBlock: {
    flex: 1,
  },
  title: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    gap: 2,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '700',
  },
  statLabel: {
    ...Typography.micro,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  quickLinksRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  quickLinkCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  pressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTextGroup: {
    flex: 1,
  },
  quickTitle: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
  },
  quickMeta: {
    ...Typography.micro,
    color: Colors.textMuted,
  },
  filterBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterPillText: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  filterPillTextActive: {
    color: Colors.textInverse,
    fontWeight: '600',
  },
  listSection: {
    gap: Spacing.md,
  },
});
