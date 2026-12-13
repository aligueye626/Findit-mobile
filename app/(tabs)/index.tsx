import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  CategoryShortcuts,
  EmptyState,
  FindItLogo,
  ItemCard,
  LoadingState,
  SearchBar,
} from '@/components';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth, useChat, useNotifications, useRecentItems } from '@/hooks';
import { ItemType, type Item, type ItemCategory } from '@/types';

export default function HomeScreen() {
  const { user } = useAuth();
  const { items: recentItems, isLoading, isRefreshing, error, refresh } = useRecentItems(8);
  const { unreadCount } = useNotifications();
  const { totalUnreadCount: unreadChatsCount } = useChat(user?.uid);

  const firstName = user?.fullName.split(' ')[0] ?? 'Student';

  const handleOpenItem = (item: Item) => {
    router.push({ pathname: '/item/[id]', params: { id: item.id } });
  };

  const handleSelectCategory = (category: ItemCategory) => {
    router.push({ pathname: '/(tabs)/search', params: { category } });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.scroll}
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
        {/* Top Navigation Bar */}
        <View style={styles.topBar}>
          <FindItLogo size="sm" />
          <View style={styles.topActions}>
            <Pressable
              onPress={() => router.push('/chat')}
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
              accessibilityRole="button"
              accessibilityLabel="Open private messages"
            >
              <Ionicons name="chatbubble-ellipses-outline" size={21} color={Colors.textPrimary} />
              {unreadChatsCount > 0 ? (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadChatsCount > 9 ? '9+' : unreadChatsCount}
                  </Text>
                </View>
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => router.push('/notifications')}
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
              accessibilityRole="button"
              accessibilityLabel="Open notifications"
            >
              <Ionicons name="notifications-outline" size={22} color={Colors.textPrimary} />
              {unreadCount > 0 ? (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        </View>

        {/* Welcome Section */}
        <View style={styles.welcomeSection}>
          <Text style={styles.greeting}>Hello, {firstName}</Text>
          <Text style={styles.welcomeSubtitle}>
            Centralized Lost & Found for the DAUST campus community.
          </Text>
        </View>

        {/* Search Trigger */}
        <View style={styles.paddedSection}>
          <SearchBar
            placeholder="Search chargers, IDs, keys, backpacks..."
            onPress={() => router.push('/(tabs)/search')}
          />
        </View>

        {/* Lost Item & Found Item Primary Actions */}
        <View style={styles.actionGrid}>
          <Pressable
            onPress={() =>
              router.push({ pathname: '/item/create', params: { type: ItemType.LOST } })
            }
            style={({ pressed }) => [
              styles.actionCard,
              styles.lostActionCard,
              Shadows.sm,
              pressed && styles.actionCardPressed,
            ]}
            accessibilityRole="button"
          >
            <View style={[styles.actionIconCircle, { backgroundColor: Colors.warningLight }]}>
              <Ionicons name="search-circle" size={26} color={Colors.warningDark} />
            </View>
            <Text style={styles.actionTitle}>Report Lost</Text>
            <Text style={styles.actionCaption}>Missing something on campus?</Text>
          </Pressable>

          <Pressable
            onPress={() =>
              router.push({ pathname: '/item/create', params: { type: ItemType.FOUND } })
            }
            style={({ pressed }) => [
              styles.actionCard,
              styles.foundActionCard,
              Shadows.sm,
              pressed && styles.actionCardPressed,
            ]}
            accessibilityRole="button"
          >
            <View style={[styles.actionIconCircle, { backgroundColor: Colors.successLight }]}>
              <Ionicons name="checkmark-circle" size={26} color={Colors.successDark} />
            </View>
            <Text style={styles.actionTitle}>Post Found</Text>
            <Text style={styles.actionCaption}>Help return an item safely</Text>
          </Pressable>
        </View>

        {/* Category Shortcuts */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Browse by Category</Text>
            <Pressable onPress={() => router.push('/(tabs)/search')} hitSlop={8}>
              <Text style={styles.seeAllText}>All filters</Text>
            </Pressable>
          </View>
          <CategoryShortcuts onSelectCategory={handleSelectCategory} />
        </View>

        {/* Recent Campus Listings (Live Supabase Realtime) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Listings</Text>
            <Pressable onPress={() => router.push('/(tabs)/search')} hitSlop={8}>
              <Text style={styles.seeAllText}>See all</Text>
            </Pressable>
          </View>

          <View style={styles.listingsList}>
            {isLoading ? (
              <LoadingState message="Loading latest campus items..." />
            ) : error ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="Unable to load listings"
                description={error}
                actionLabel="Try Again"
                onActionPress={refresh}
              />
            ) : recentItems.length > 0 ? (
              recentItems.map((item) => (
                <ItemCard key={item.id} item={item} onPress={handleOpenItem} />
              ))
            ) : (
              <EmptyState
                icon="compass-outline"
                title="No listings posted yet"
                description="Be the first to report a lost belonging or post an item you found on campus."
                actionLabel="Create Listing"
                onActionPress={() => router.push('/item/create')}
              />
            )}
          </View>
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
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconButtonPressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  notifBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  notifBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textInverse,
  },
  welcomeSection: {
    paddingHorizontal: Spacing.base,
    gap: 4,
  },
  greeting: {
    ...Typography.hero,
    color: Colors.textPrimary,
  },
  welcomeSubtitle: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  paddedSection: {
    paddingHorizontal: Spacing.base,
  },
  actionGrid: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.base,
    gap: Spacing.md,
  },
  actionCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.base,
    gap: 6,
  },
  lostActionCard: {
    borderColor: Colors.warningBorder,
  },
  foundActionCard: {
    borderColor: Colors.successBorder,
  },
  actionCardPressed: {
    backgroundColor: Colors.surfaceSubtle,
    transform: [{ scale: 0.985 }],
  },
  actionIconCircle: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  actionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  actionCaption: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  sectionBlock: {
    gap: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  seeAllText: {
    ...Typography.captionSemibold,
    color: Colors.primary,
  },
  listingsList: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.md,
  },
});
