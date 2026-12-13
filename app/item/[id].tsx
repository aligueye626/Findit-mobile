import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Badge, Button, EmptyState, Input, LoadingState, ScreenHeader } from '@/components';
import { CATEGORY_MAP, ITEM_STATUS_META } from '@/constants/categories';
import { formatFullDateTime, formatIncidentDate } from '@/constants/dates';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth, useItemById, useItemClaim } from '@/hooks';
import { getClaimErrorMessage } from '@/services/claimService';
import { getItemErrorMessage, itemService } from '@/services/itemService';
import { getReportErrorMessage, reportService } from '@/services/reportService';
import { ClaimStatus, ItemStatus, ItemType, REPORT_REASONS } from '@/types';

export default function ItemDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, isAdmin } = useAuth();
  const { item, isLoading, error, refresh } = useItemById(id);
  const {
    existingClaim,
    isLoading: isClaimLoading,
    isSubmitting: isSubmittingClaim,
    submitClaim,
  } = useItemClaim(item?.id, user?.uid);

  const [isDeleting, setIsDeleting] = useState(false);

  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Item Details" showBack />
        <LoadingState message="Loading item details..." />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Item Details" showBack />
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load item"
            description={error}
            actionLabel="Retry"
            onActionPress={refresh}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!item) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Item Details" showBack />
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="alert-circle-outline"
            title="Item not found"
            description="This listing may have been removed or returned to its owner."
            actionLabel="Back to Search"
            onActionPress={() => router.replace('/(tabs)/search')}
          />
        </View>
      </SafeAreaView>
    );
  }

  const categoryMeta = CATEGORY_MAP[item.category];
  const statusMeta = ITEM_STATUS_META[item.status];
  const isLost = item.type === ItemType.LOST;
  const isOwner = Boolean(user && item.ownerId === user.uid);
  const canModify = isOwner || isAdmin;
  const isClosedOrReturned =
    item.status === ItemStatus.RETURNED || item.status === ItemStatus.CLOSED;

  const ownerInitials = item.ownerName
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleDelete = () => {
    if (!user || isDeleting) return;

    Alert.alert(
      'Delete Publication',
      `Are you sure you want to delete "${item.title}"? This will also remove any attached photo.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await itemService.deleteItem({
                item,
                requesterId: user.uid,
                isAdmin,
              });
              router.back();
            } catch (err) {
              Alert.alert('Delete Failed', getItemErrorMessage(err));
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  };

  const handleRequestClaim = () => {
    if (!user || isSubmittingClaim) return;

    Alert.alert(
      isLost ? 'Report Found Match' : 'Claim This Item',
      isLost
        ? `Notify ${item.ownerName} that you found "${item.title}"? Once accepted, a private 1-to-1 chat will open.`
        : `Send a recovery request to ${item.ownerName} for "${item.title}"? Once accepted, a private 1-to-1 chat will open.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send Request',
          onPress: async () => {
            try {
              await submitClaim({
                item,
                claimantName: user.fullName,
              });
              Alert.alert(
                'Claim Sent',
                `${item.ownerName} has been notified. Once accepted, a private chat will open to coordinate return.`,
              );
            } catch (err) {
              Alert.alert('Claim Failed', getClaimErrorMessage(err));
            }
          },
        },
      ],
    );
  };

  const handleOpenReportModal = () => {
    setReportError(null);
    setSelectedReason(REPORT_REASONS[0]);
    setReportDetails('');
    setReportModalVisible(true);
  };

  const handleSubmitReport = async () => {
    if (!user) return;
    setReportError(null);
    setIsSubmittingReport(true);
    try {
      await reportService.submitReport({
        item,
        reporterId: user.uid,
        reporterName: user.fullName,
        reason: selectedReason,
        details: reportDetails,
      });
      setReportModalVisible(false);
      Alert.alert(
        'Report Submitted',
        'Thank you for helping keep FindIt safe. The DAUST administrator has been notified to review this listing.',
      );
    } catch (err) {
      setReportError(getReportErrorMessage(err));
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const renderNonOwnerBottomAction = () => {
    if (isClaimLoading) {
      return (
        <Button
          title="Checking claim status..."
          loading
          disabled
          fullWidth
          size="lg"
          onPress={() => {}}
        />
      );
    }

    if (existingClaim) {
      if (existingClaim.status === ClaimStatus.ACCEPTED && existingClaim.conversationId) {
        return (
          <Button
            title="Open Private Chat"
            icon="chatbubbles-outline"
            variant="success"
            size="lg"
            fullWidth
            onPress={() =>
              router.push({
                pathname: '/chat/[id]',
                params: { id: existingClaim.conversationId! },
              })
            }
          />
        );
      }

      if (existingClaim.status === ClaimStatus.PENDING) {
        return (
          <>
            <Button
              title="Claim Pending"
              icon="hourglass-outline"
              variant="outline"
              size="md"
              disabled
              style={styles.bottomButton}
              onPress={() => {}}
            />
            <Button
              title="View My Claims"
              icon="hand-left-outline"
              variant="secondary"
              size="md"
              style={styles.bottomButton}
              onPress={() => router.push('/claims')}
            />
          </>
        );
      }

      if (existingClaim.status === ClaimStatus.COMPLETED) {
        return (
          <Button
            title="Recovery Completed"
            icon="checkmark-done-circle-outline"
            variant="success"
            size="lg"
            disabled
            fullWidth
            onPress={() => {}}
          />
        );
      }

      return (
        <Button
          title="Claim Was Not Approved"
          icon="close-circle-outline"
          variant="outline"
          size="lg"
          disabled
          fullWidth
          onPress={() => {}}
        />
      );
    }

    return (
      <Button
        title={
          isClosedOrReturned
            ? `Listing ${statusMeta.label}`
            : isLost
              ? 'I Found This Item'
              : 'I think this is mine'
        }
        icon="hand-left-outline"
        variant="primary"
        size="lg"
        loading={isSubmittingClaim}
        disabled={isClosedOrReturned || isSubmittingClaim}
        fullWidth
        onPress={handleRequestClaim}
      />
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Item Details"
        subtitle={categoryMeta.label}
        showBack
        rightAction={
          !isOwner ? (
            <Pressable
              onPress={handleOpenReportModal}
              style={({ pressed }) => [styles.reportHeaderBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Report inappropriate listing"
              hitSlop={8}
            >
              <Ionicons name="flag-outline" size={18} color={Colors.dangerDark} />
            </Pressable>
          ) : undefined
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Photograph / Category Visual */}
        <View style={[styles.heroBox, { backgroundColor: categoryMeta.tintBg }]}>
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.heroImage}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <View style={styles.heroPlaceholder}>
              <View style={styles.heroIconCircle}>
                <Ionicons name={categoryMeta.icon} size={44} color={categoryMeta.tintColor} />
              </View>
              <Text style={styles.heroCaption}>No photograph attached · {categoryMeta.label}</Text>
            </View>
          )}
        </View>

        {/* Badges & Title */}
        <View style={styles.mainInfo}>
          <View style={styles.badgesRow}>
            <Badge
              label={isLost ? 'Lost Item' : 'Found Item'}
              tone={isLost ? 'lost' : 'found'}
              icon={isLost ? 'alert-circle-outline' : 'checkmark-circle-outline'}
              size="md"
            />
            <Badge
              label={statusMeta.label}
              tone={statusMeta.tone}
              icon={statusMeta.icon}
              size="md"
            />
          </View>

          <Text style={styles.title}>{item.title}</Text>
        </View>

        {/* Structured Metadata Card */}
        <View style={[styles.detailsCard, Shadows.sm]}>
          <View style={styles.detailRow}>
            <View style={styles.detailIcon}>
              <Ionicons name="location-outline" size={18} color={Colors.primary} />
            </View>
            <View style={styles.detailTextGroup}>
              <Text style={styles.detailLabel}>Campus Location</Text>
              <Text style={styles.detailValue}>{item.location}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <View style={styles.detailIcon}>
              <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
            </View>
            <View style={styles.detailTextGroup}>
              <Text style={styles.detailLabel}>
                {isLost ? 'Incident Date (Lost)' : 'Incident Date (Found)'}
              </Text>
              <Text style={styles.detailValue}>{formatIncidentDate(item.incidentDate)}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <View style={styles.detailIcon}>
              <Ionicons name="time-outline" size={18} color={Colors.primary} />
            </View>
            <View style={styles.detailTextGroup}>
              <Text style={styles.detailLabel}>Published On</Text>
              <Text style={styles.detailValue}>{formatFullDateTime(item.createdAt)}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <View style={styles.detailIcon}>
              <Ionicons name={categoryMeta.icon} size={18} color={Colors.primary} />
            </View>
            <View style={styles.detailTextGroup}>
              <Text style={styles.detailLabel}>Category</Text>
              <Text style={styles.detailValue}>{categoryMeta.label}</Text>
            </View>
          </View>
        </View>

        {/* Description (shown only when present on existing items) */}
        {item.description.trim().length > 0 ? (
          <View style={[styles.sectionCard, Shadows.sm]}>
            <Text style={styles.sectionTitle}>Description</Text>
            <Text style={styles.description}>{item.description}</Text>
          </View>
        ) : null}

        {/* Privacy-Safe Publisher Information */}
        <View style={[styles.sectionCard, Shadows.sm]}>
          <Text style={styles.sectionTitle}>Published By</Text>
          <View style={styles.reporterRow}>
            <View style={styles.reporterAvatar}>
              <Text style={styles.reporterInitials}>{ownerInitials || 'DM'}</Text>
            </View>
            <View style={styles.reporterInfo}>
              <Text style={styles.reporterName}>
                {item.ownerName}
                {isOwner ? ' (You)' : ''}
              </Text>
              <Text style={styles.reporterDept}>
                {item.ownerDepartment ?? 'DAUST Campus Member'}
              </Text>
            </View>
          </View>

          <View style={styles.privacyNote}>
            <Ionicons name="lock-closed-outline" size={15} color={Colors.textSecondary} />
            <Text style={styles.privacyNoteText}>
              Phone numbers are never displayed publicly. Submit a claim request and once accepted, a private 1-to-1 chat opens between you and the publisher.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={styles.bottomBar}>
        {canModify ? (
          <>
            <Button
              title="Edit"
              icon="create-outline"
              variant="secondary"
              size="md"
              disabled={isDeleting}
              style={styles.bottomButton}
              onPress={() =>
                router.push({ pathname: '/item/edit/[id]', params: { id: item.id } })
              }
            />
            <Button
              title="Delete"
              icon="trash-outline"
              variant="danger"
              size="md"
              loading={isDeleting}
              disabled={isDeleting}
              style={styles.bottomButton}
              onPress={handleDelete}
            />
          </>
        ) : (
          renderNonOwnerBottomAction()
        )}
      </View>

      {/* Report Inappropriate Listing Modal */}
      <Modal
        visible={reportModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Report Listing</Text>
            <Pressable
              onPress={() => setReportModalVisible(false)}
              disabled={isSubmittingReport}
              hitSlop={10}
            >
              <Ionicons name="close" size={24} color={Colors.textPrimary} />
            </Pressable>
          </View>

          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.reportIntro}>
                Help keep DAUST FindIt trustworthy. Select why you are reporting &quot;{item.title}&quot;.
              </Text>

              {reportError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={18} color={Colors.dangerDark} />
                  <Text style={styles.errorBannerText}>{reportError}</Text>
                </View>
              ) : null}

              <View style={styles.reasonList}>
                {REPORT_REASONS.map((reason) => {
                  const active = selectedReason === reason;
                  return (
                    <Pressable
                      key={reason}
                      disabled={isSubmittingReport}
                      onPress={() => setSelectedReason(reason)}
                      style={[styles.reasonRow, active && styles.reasonRowActive]}
                    >
                      <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                        {reason}
                      </Text>
                      <Ionicons
                        name={active ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={active ? Colors.primary : Colors.iconMuted}
                      />
                    </Pressable>
                  );
                })}
              </View>

              <Input
                label="Additional Details"
                placeholder="Optional context for the administrator..."
                value={reportDetails}
                onChangeText={setReportDetails}
                multiline
                optional
                editable={!isSubmittingReport}
              />

              <View style={styles.modalActions}>
                <Button
                  title="Submit Report"
                  icon="flag-outline"
                  variant="danger"
                  size="lg"
                  loading={isSubmittingReport}
                  disabled={isSubmittingReport}
                  fullWidth
                  onPress={handleSubmitReport}
                />
                <Button
                  title="Cancel"
                  variant="ghost"
                  size="md"
                  disabled={isSubmittingReport}
                  fullWidth
                  onPress={() => setReportModalVisible(false)}
                />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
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
  flex: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    padding: Spacing.base,
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: Spacing.xl,
    gap: Spacing.base,
  },
  heroBox: {
    height: 240,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroPlaceholder: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  heroIconCircle: {
    width: 82,
    height: 82,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCaption: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  mainInfo: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  title: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  detailsCard: {
    marginHorizontal: Spacing.base,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.base,
    gap: Spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  detailIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTextGroup: {
    flex: 1,
  },
  detailLabel: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  detailValue: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  sectionCard: {
    marginHorizontal: Spacing.base,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  sectionTitle: {
    ...Typography.h3,
    color: Colors.textPrimary,
  },
  description: {
    ...Typography.body,
    color: Colors.textSecondary,
    lineHeight: 23,
  },
  reporterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: 2,
  },
  reporterAvatar: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reporterInitials: {
    ...Typography.bodySemibold,
    color: Colors.primary,
  },
  reporterInfo: {
    flex: 1,
  },
  reporterName: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
  },
  reporterDept: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: Colors.surfaceSubtle,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginTop: 4,
  },
  privacyNoteText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  bottomBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.md,
  },
  bottomButton: {
    flex: 1,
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
  modalContent: {
    padding: Spacing.base,
    gap: Spacing.base,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: Colors.dangerLight,
    borderColor: Colors.dangerBorder,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  errorBannerText: {
    ...Typography.caption,
    color: Colors.dangerDark,
    flex: 1,
  },
  modalActions: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  reportHeaderBtn: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.dangerLight,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
  reportIntro: {
    ...Typography.body,
    color: Colors.textSecondary,
  },
  reasonList: {
    gap: Spacing.sm,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 13,
    gap: Spacing.sm,
  },
  reasonRowActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primaryBorder,
  },
  reasonText: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    flex: 1,
  },
  reasonTextActive: {
    color: Colors.primaryDark,
    fontWeight: '600',
  },
});
