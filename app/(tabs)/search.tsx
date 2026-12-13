import { useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  CategoryFilter,
  EmptyState,
  ItemCard,
  LoadingState,
  SearchBar,
} from '@/components';
import {
  DAUST_CAMPUS_LOCATIONS,
  ITEM_STATUS_LIST,
  ITEM_STATUS_META,
} from '@/constants/categories';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { useItems } from '@/hooks';
import { ItemCategory, ItemStatus, ItemType, type Item } from '@/types';

const TYPE_OPTIONS: { value: ItemType | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All Items' },
  { value: ItemType.LOST, label: 'Lost' },
  { value: ItemType.FOUND, label: 'Found' },
];

const SEARCHABLE_STATUSES = ITEM_STATUS_LIST.filter(
  (itemStatus) => itemStatus !== ItemStatus.RETURNED,
);

export default function SearchScreen() {
  const params = useLocalSearchParams<{ category?: string; type?: string }>();
  const {
    items,
    query,
    setQuery,
    type,
    setType,
    category,
    setCategory,
    location,
    setLocation,
    status,
    setStatus,
    resetFilters,
    isLoading,
    isRefreshing,
    error,
    refresh,
  } = useItems();

  const [locationModalVisible, setLocationModalVisible] = useState(false);

  useEffect(() => {
    if (
      params.category &&
      Object.values(ItemCategory).includes(params.category as ItemCategory)
    ) {
      setCategory(params.category as ItemCategory);
    }
    if (params.type === ItemType.LOST || params.type === ItemType.FOUND) {
      setType(params.type);
    }
  }, [params.category, params.type, setCategory, setType]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    type !== 'ALL' ||
    category !== 'ALL' ||
    location !== 'ALL' ||
    status !== 'ALL';

  const handleOpenItem = (item: Item) => {
    router.push({ pathname: '/item/[id]', params: { id: item.id } });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Search Listings</Text>
        <Text style={styles.subtitle}>
          Search DAUST items by title, type, category, location, or status.
        </Text>

        <View style={styles.searchWrap}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search by item title..."
          />
        </View>

        {/* Lost / Found Segmented Filter */}
        <View style={styles.segmentedControl}>
          {TYPE_OPTIONS.map((option) => {
            const active = type === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setType(option.value)}
                style={[styles.segment, active && styles.segmentActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Category Chips */}
      <View style={styles.filterSection}>
        <CategoryFilter selected={category} onSelect={setCategory} />
      </View>

      {/* Location & Status Filter Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.secondaryFilterScroll}
        contentContainerStyle={styles.secondaryFilterRow}
      >
        <Pressable
          onPress={() => setLocationModalVisible(true)}
          style={[
            styles.secondaryChip,
            location !== 'ALL' && styles.secondaryChipActive,
          ]}
        >
          <Ionicons
            name="location-outline"
            size={14}
            color={location !== 'ALL' ? Colors.primary : Colors.textSecondary}
          />
          <Text
            style={[
              styles.secondaryChipText,
              location !== 'ALL' && styles.secondaryChipTextActive,
            ]}
            numberOfLines={1}
          >
            {location === 'ALL' ? 'Location: All' : location}
          </Text>
          <Ionicons
            name="chevron-down"
            size={13}
            color={location !== 'ALL' ? Colors.primary : Colors.textMuted}
          />
        </Pressable>

        <Pressable
          onPress={() => setStatus('ALL')}
          style={[styles.secondaryChip, status === 'ALL' && styles.secondaryChipActive]}
        >
          <Text
            style={[
              styles.secondaryChipText,
              status === 'ALL' && styles.secondaryChipTextActive,
            ]}
          >
            Status: All
          </Text>
        </Pressable>

        {SEARCHABLE_STATUSES.map((itemStatus) => {
          const active = status === itemStatus;
          const meta = ITEM_STATUS_META[itemStatus];
          return (
            <Pressable
              key={itemStatus}
              onPress={() => setStatus(itemStatus)}
              style={[styles.secondaryChip, active && styles.secondaryChipActive]}
            >
              <Text
                style={[
                  styles.secondaryChipText,
                  active && styles.secondaryChipTextActive,
                ]}
              >
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Results Summary Bar */}
      <View style={styles.resultsMetaRow}>
        <Text style={styles.resultsCount}>
          {items.length} {items.length === 1 ? 'listing' : 'listings'} found
        </Text>
        {hasActiveFilters ? (
          <Pressable onPress={resetFilters} hitSlop={8}>
            <Text style={styles.resetText}>Reset filters</Text>
          </Pressable>
        ) : null}
      </View>

      {isLoading ? (
        <LoadingState message="Searching campus listings..." />
      ) : error ? (
        <View style={styles.padded}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load listings"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ItemCard item={item} onPress={handleOpenItem} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="No matching items"
              description={
                hasActiveFilters
                  ? 'Try adjusting your title search, category, location, or status filters.'
                  : 'No lost or found items have been published on campus yet.'
              }
              actionLabel={hasActiveFilters ? 'Clear Filters' : 'Create Listing'}
              onActionPress={
                hasActiveFilters ? resetFilters : () => router.push('/item/create')
              }
            />
          }
        />
      )}

      {/* Location Picker Modal */}
      <Modal
        visible={locationModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setLocationModalVisible(false)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filter by Campus Location</Text>
            <Pressable onPress={() => setLocationModalVisible(false)} hitSlop={10}>
              <Ionicons name="close" size={24} color={Colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalList}>
            <Pressable
              onPress={() => {
                setLocation('ALL');
                setLocationModalVisible(false);
              }}
              style={[styles.locationRow, location === 'ALL' && styles.locationRowActive]}
            >
              <Text
                style={[
                  styles.locationRowText,
                  location === 'ALL' && styles.locationRowTextActive,
                ]}
              >
                All DAUST Locations
              </Text>
              {location === 'ALL' ? (
                <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
              ) : null}
            </Pressable>

            {DAUST_CAMPUS_LOCATIONS.map((place) => {
              const selected = location === place;
              return (
                <Pressable
                  key={place}
                  onPress={() => {
                    setLocation(place);
                    setLocationModalVisible(false);
                  }}
                  style={[styles.locationRow, selected && styles.locationRowActive]}
                >
                  <Text
                    style={[
                      styles.locationRowText,
                      selected && styles.locationRowTextActive,
                    ]}
                  >
                    {place}
                  </Text>
                  {selected ? (
                    <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  title: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  searchWrap: {
    marginTop: 4,
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: 4,
    marginTop: 4,
  },
  segment: {
    flex: 1,
    height: 36,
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
  filterSection: {
    marginTop: Spacing.md,
  },
  secondaryFilterScroll: {
    flexGrow: 0,
    marginTop: Spacing.sm,
  },
  secondaryFilterRow: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  secondaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 5,
    maxWidth: 210,
  },
  secondaryChipActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primaryBorder,
  },
  secondaryChipText: {
    ...Typography.micro,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  secondaryChipTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },
  resultsMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  resultsCount: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  resetText: {
    ...Typography.captionSemibold,
    color: Colors.primary,
  },
  padded: {
    paddingHorizontal: Spacing.base,
  },
  listContent: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  modalList: {
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  locationRowActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primaryBorder,
  },
  locationRowText: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  locationRowTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },
});
