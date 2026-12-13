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
import {
  Badge,
  Button,
  EmptyState,
  ItemCard,
  LoadingState,
  ScreenHeader,
} from '@/components';
import { formatPublishedDate } from '@/constants/dates';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAdmin, useAuth } from '@/hooks';
import { getAuthErrorMessage } from '@/services/authService';
import { getItemErrorMessage } from '@/services/itemService';
import { getReportErrorMessage } from '@/services/reportService';
import { ItemStatus, ItemType, ReportStatus, type Item, type ItemReport } from '@/types';

type AdminTab = 'overview' | 'reports' | 'listings';

function getReportStatusBadge(status: ReportStatus) {
  switch (status) {
    case ReportStatus.RESOLVED:
      return { label: 'Resolved', tone: 'success' as const };
    case ReportStatus.DISMISSED:
      return { label: 'Dismissed', tone: 'neutral' as const };
    default:
      return { label: 'Pending', tone: 'warning' as const };
  }
}

export default function AdminDashboardScreen() {
  const { isAdmin, user, refreshSession } = useAuth();
  const {
    stats,
    items,
    reports,
    isLoading,
    isRefreshing,
    error,
    busyId,
    refresh,
    resolveReport,
    dismissReport,
    removeListing,
    closeListing,
  } = useAdmin(user?.uid, isAdmin);

  const [isRefreshingClaims, setIsRefreshingClaims] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [listingFilter, setListingFilter] = useState<ItemType | 'ALL'>('ALL');

  const pendingReports = useMemo(
    () => reports.filter((r) => r.status === ReportStatus.PENDING),
    [reports],
  );

  const filteredItems = useMemo(() => {
    if (listingFilter === 'ALL') return items;
    return items.filter((item) => item.type === listingFilter);
  }, [items, listingFilter]);

  const handleRefreshClaims = async () => {
    setIsRefreshingClaims(true);
    try {
      await refreshSession();
    } catch (err) {
      Alert.alert('Refresh Failed', getAuthErrorMessage(err));
    } finally {
      setIsRefreshingClaims(false);
    }
  };

  const handleDismissReport = async (report: ItemReport) => {
    try {
      await dismissReport(report.id);
    } catch (err) {
      Alert.alert('Action Failed', getReportErrorMessage(err));
    }
  };

  const handleResolveReport = async (report: ItemReport) => {
    try {
      await resolveReport(report.id);
    } catch (err) {
      Alert.alert('Action Failed', getReportErrorMessage(err));
    }
  };

  const handleRemoveReportedListing = (report: ItemReport) => {
    const targetItem = items.find((i) => i.id === report.itemId);
    if (!targetItem) {
      Alert.alert(
        'Listing Already Removed',
        'This listing no longer exists. Would you like to mark the report as Resolved?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Mark Resolved', onPress: () => handleResolveReport(report) },
        ],
      );
      return;
    }

    Alert.alert(
      'Remove Inappropriate Listing',
      `Delete "${targetItem.title}" and mark this report as Resolved? This also removes its uploaded image.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove Listing',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeListing(targetItem, report.id);
              Alert.alert('Removed', 'Listing deleted and report marked Resolved.');
            } catch (err) {
              Alert.alert('Removal Failed', getItemErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  const handleDeleteListing = (item: Item) => {
    Alert.alert(
      'Remove Listing (Moderation)',
      `Permanently remove "${item.title}" posted by ${item.ownerName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeListing(item);
            } catch (err) {
              Alert.alert('Delete Failed', getItemErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  const handleCloseListing = async (item: Item) => {
    try {
      await closeListing(item.id);
    } catch (err) {
      Alert.alert('Update Failed', getItemErrorMessage(err));
    }
  };

  // Strict client guard (reinforced server-side by Supabase RLS & JWT app_metadata)
  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader
          title="Admin Dashboard"
          subtitle="DAUST Moderation & Oversight"
          showBack
        />
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={[styles.guardCard, styles.guardCardRestricted, Shadows.sm]}>
            <View style={styles.guardHeader}>
              <View style={styles.guardIcon}>
                <Ionicons name="shield-half-outline" size={24} color={Colors.warningDark} />
              </View>
              <View style={styles.guardTitleBlock}>
                <Text style={styles.guardTitle}>Administrator Access Restricted</Text>
                <Badge label="Student Role · Access Denied" tone="warning" />
              </View>
            </View>
            <Text style={[styles.guardDescription, { color: Colors.warningDark }]}>
              Only the predefined DAUST administrator with verified server-side Supabase JWT `app_metadata` (`role: &quot;admin&quot;`) can access moderation tools, user reports, and platform statistics.
            </Text>
          </View>

          <Button
            title="Refresh Account Permissions"
            icon="refresh-outline"
            variant="secondary"
            size="md"
            loading={isRefreshingClaims}
            disabled={isRefreshingClaims}
            fullWidth
            onPress={handleRefreshClaims}
          />
          <Button
            title="Return to Profile"
            variant="outline"
            size="md"
            fullWidth
            onPress={() => router.back()}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Admin Dashboard"
        subtitle={`Verified Admin · ${user?.email ?? ''}`}
        showBack
      />

      {/* Segmented Navigation: Overview / Reports / Listings */}
      <View style={styles.tabWrap}>
        <View style={styles.segmentedControl}>
          {(
            [
              { id: 'overview', label: 'Overview' },
              {
                id: 'reports',
                label:
                  pendingReports.length > 0
                    ? `Reports (${pendingReports.length})`
                    : 'Reports',
              },
              { id: 'listings', label: `Listings (${items.length})` },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.segment, active && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading ? (
        <LoadingState message="Loading DAUST platform analytics & reports..." />
      ) : error ? (
        <View style={styles.padded}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load admin data"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      ) : (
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
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' ? (
            <>
              <View style={[styles.guardCard, styles.guardCardAdmin, Shadows.sm]}>
                <View style={styles.guardHeader}>
                  <View style={styles.guardIcon}>
                    <Ionicons name="shield-checkmark" size={24} color={Colors.successDark} />
                  </View>
                  <View style={styles.guardTitleBlock}>
                    <Text style={styles.guardTitle}>DAUST Moderation Active</Text>
                    <Badge label="Admin Role Verified" tone="success" />
                  </View>
                </View>
                <Text style={[styles.guardDescription, { color: Colors.successDark }]}>
                  Monitor campus Lost & Found activity, review user reports, and remove inappropriate listings.
                </Text>
              </View>

              <Text style={styles.sectionTitle}>Platform Statistics</Text>
              <View style={styles.statsGrid}>
                {[
                  {
                    label: 'Registered Users',
                    value: stats.totalUsers,
                    icon: 'people-outline' as const,
                    color: Colors.primary,
                    bg: Colors.primaryLight,
                  },
                  {
                    label: 'Total Lost Items',
                    value: stats.totalLostItems,
                    icon: 'alert-circle-outline' as const,
                    color: Colors.warningDark,
                    bg: Colors.warningLight,
                  },
                  {
                    label: 'Total Found Items',
                    value: stats.totalFoundItems,
                    icon: 'checkmark-circle-outline' as const,
                    color: Colors.successDark,
                    bg: Colors.successLight,
                  },
                  {
                    label: 'Active Listings',
                    value: stats.activeListings,
                    icon: 'radio-button-on-outline' as const,
                    color: Colors.primary,
                    bg: Colors.primaryLight,
                  },
                  {
                    label: 'Returned Items',
                    value: stats.returnedItems,
                    icon: 'checkmark-done-outline' as const,
                    color: Colors.successDark,
                    bg: Colors.successLight,
                  },
                  {
                    label: 'Pending Reports',
                    value: stats.pendingReports,
                    icon: 'flag-outline' as const,
                    color: stats.pendingReports > 0 ? Colors.dangerDark : Colors.textMuted,
                    bg: stats.pendingReports > 0 ? Colors.dangerLight : Colors.surfaceSubtle,
                  },
                ].map((stat) => (
                  <View key={stat.label} style={[styles.statCard, Shadows.sm]}>
                    <View style={[styles.statIconBox, { backgroundColor: stat.bg }]}>
                      <Ionicons name={stat.icon} size={18} color={stat.color} />
                    </View>
                    <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
                    <Text style={styles.statLabel}>{stat.label}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.quickActionRow}>
                <Button
                  title={`Review Reports (${pendingReports.length})`}
                  icon="flag-outline"
                  variant={pendingReports.length > 0 ? 'danger' : 'secondary'}
                  size="md"
                  style={styles.flexBtn}
                  onPress={() => setActiveTab('reports')}
                />
                <Button
                  title="Moderate Listings"
                  icon="albums-outline"
                  variant="outline"
                  size="md"
                  style={styles.flexBtn}
                  onPress={() => setActiveTab('listings')}
                />
              </View>
            </>
          ) : null}

          {/* REPORTS QUEUE TAB */}
          {activeTab === 'reports' ? (
            <View style={styles.listSection}>
              {reports.length > 0 ? (
                reports.map((report) => {
                  const statusMeta = getReportStatusBadge(report.status);
                  const isBusy = busyId === report.id;
                  const isPending = report.status === ReportStatus.PENDING;

                  return (
                    <View key={report.id} style={[styles.reportCard, Shadows.sm]}>
                      <View style={styles.reportTopRow}>
                        <Badge label={statusMeta.label} tone={statusMeta.tone} size="md" />
                        <Text style={styles.timeText}>
                          {formatPublishedDate(report.createdAt)}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/item/[id]',
                            params: { id: report.itemId },
                          })
                        }
                        style={styles.reportItemLink}
                      >
                        <Text style={styles.reportItemTitle} numberOfLines={2}>
                          {report.itemTitle}
                        </Text>
                        <Ionicons name="open-outline" size={16} color={Colors.primary} />
                      </Pressable>

                      <View style={styles.reasonBox}>
                        <Text style={styles.reasonLabel}>
                          Reason · Reported by {report.reporterName}
                        </Text>
                        <Text style={styles.reasonValue}>{report.reason}</Text>
                        {report.details ? (
                          <Text style={styles.reasonDetails}>{report.details}</Text>
                        ) : null}
                      </View>

                      {report.resolutionNote ? (
                        <Text style={styles.resolutionNote}>
                          Resolution: {report.resolutionNote}
                        </Text>
                      ) : null}

                      {isPending ? (
                        <View style={styles.reportActions}>
                          <Button
                            title="Dismiss"
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            style={styles.flexBtn}
                            onPress={() => handleDismissReport(report)}
                          />
                          <Button
                            title="Resolve"
                            variant="secondary"
                            size="sm"
                            disabled={isBusy}
                            style={styles.flexBtn}
                            onPress={() => handleResolveReport(report)}
                          />
                          <Button
                            title="Remove Item"
                            variant="danger"
                            size="sm"
                            loading={isBusy}
                            disabled={isBusy}
                            style={styles.flexBtn}
                            onPress={() => handleRemoveReportedListing(report)}
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })
              ) : (
                <EmptyState
                  icon="checkmark-circle-outline"
                  title="No user reports"
                  description="All campus listings are clear. Submitted user reports will appear here for review."
                />
              )}
            </View>
          ) : null}

          {/* ALL LISTINGS MODERATION TAB */}
          {activeTab === 'listings' ? (
            <View style={styles.listSection}>
              <View style={styles.filterPillsRow}>
                {(
                  [
                    { value: 'ALL', label: 'All Listings' },
                    { value: ItemType.LOST, label: 'Lost' },
                    { value: ItemType.FOUND, label: 'Found' },
                  ] as const
                ).map((pill) => {
                  const active = listingFilter === pill.value;
                  return (
                    <Pressable
                      key={pill.value}
                      onPress={() => setListingFilter(pill.value)}
                      style={[styles.filterPill, active && styles.filterPillActive]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          active && styles.filterPillTextActive,
                        ]}
                      >
                        {pill.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {filteredItems.length > 0 ? (
                filteredItems.map((item) => (
                  <View key={item.id} style={styles.modItemWrap}>
                    <ItemCard
                      item={item}
                      onPress={(selected) =>
                        router.push({ pathname: '/item/[id]', params: { id: selected.id } })
                      }
                      onEditPress={(selected) =>
                        router.push({
                          pathname: '/item/edit/[id]',
                          params: { id: selected.id },
                        })
                      }
                      onDeletePress={handleDeleteListing}
                    />
                    {item.status !== ItemStatus.CLOSED && item.status !== ItemStatus.RETURNED ? (
                      <Button
                        title="Close Listing (Moderation)"
                        icon="lock-closed-outline"
                        variant="outline"
                        size="sm"
                        loading={busyId === item.id}
                        disabled={busyId === item.id}
                        onPress={() => handleCloseListing(item)}
                      />
                    ) : null}
                  </View>
                ))
              ) : (
                <EmptyState
                  icon="albums-outline"
                  title="No listings found"
                  description="There are currently no items matching this moderation filter."
                />
              )}
            </View>
          ) : null}
        </ScrollView>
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
  scrollContent: {
    padding: Spacing.base,
    gap: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  guardCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.base,
    gap: Spacing.md,
  },
  guardCardRestricted: {
    backgroundColor: Colors.warningLight,
    borderColor: Colors.warningBorder,
  },
  guardCardAdmin: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.successBorder,
  },
  guardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  guardIcon: {
    width: 46,
    height: 46,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guardTitleBlock: {
    flex: 1,
    gap: 4,
  },
  guardTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  guardDescription: {
    ...Typography.caption,
    lineHeight: 19,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    marginBottom: -Spacing.sm,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  statCard: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 6,
  },
  statIconBox: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
  },
  statLabel: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  listSection: {
    gap: Spacing.md,
  },
  reportCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.base,
    gap: Spacing.md,
  },
  reportTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  reportItemLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  reportItemTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
    flex: 1,
  },
  reasonBox: {
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    gap: 4,
  },
  reasonLabel: {
    ...Typography.micro,
    color: Colors.textMuted,
    textTransform: 'uppercase',
  },
  reasonValue: {
    ...Typography.bodySemibold,
    color: Colors.dangerDark,
  },
  reasonDetails: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  resolutionNote: {
    ...Typography.caption,
    color: Colors.successDark,
    fontStyle: 'italic',
  },
  reportActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  filterPillsRow: {
    flexDirection: 'row',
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
  modItemWrap: {
    gap: Spacing.xs,
  },
});
