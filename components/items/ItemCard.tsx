import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { CATEGORY_MAP, ITEM_STATUS_META } from '@/constants/categories';
import { formatIncidentDate, formatPublishedDate } from '@/constants/dates';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { ItemStatus, ItemType, type Item } from '@/types';
import { Badge } from '@/components/ui/Badge';

interface ItemCardProps {
  item: Item;
  onPress: (item: Item) => void;
  showStatus?: boolean;
  onEditPress?: (item: Item) => void;
  onDeletePress?: (item: Item) => void;
}

export function ItemCard({
  item,
  onPress,
  showStatus = true,
  onEditPress,
  onDeletePress,
}: ItemCardProps) {
  const categoryMeta = CATEGORY_MAP[item.category];
  const isLost = item.type === ItemType.LOST;
  const statusMeta = ITEM_STATUS_META[item.status];
  const shouldShowStatusBadge = showStatus && item.status !== ItemStatus.ACTIVE;

  return (
    <View style={[styles.wrapper, Shadows.sm]}>
      <Pressable
        onPress={() => onPress(item)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.cardBody, pressed && styles.cardPressed]}
      >
        <View style={[styles.thumbnail, { backgroundColor: categoryMeta.tintBg }]}>
          {item.imageUrl ? (
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.thumbnailImage}
              contentFit="cover"
              transition={200}
            />
          ) : (
            <Ionicons
              name={categoryMeta.icon}
              size={28}
              color={categoryMeta.tintColor}
            />
          )}
        </View>

        <View style={styles.content}>
          <View style={styles.topRow}>
            <View style={styles.badgesRow}>
              <Badge
                label={isLost ? 'Lost' : 'Found'}
                tone={isLost ? 'lost' : 'found'}
                icon={isLost ? 'alert-circle-outline' : 'checkmark-circle-outline'}
              />
              {shouldShowStatusBadge ? (
                <Badge label={statusMeta.label} tone={statusMeta.tone} />
              ) : null}
            </View>
            <Text style={styles.timeText} numberOfLines={1}>
              {formatPublishedDate(item.createdAt)}
            </Text>
          </View>

          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons name="location-outline" size={14} color={Colors.textMuted} />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.location}
              </Text>
            </View>
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.categoryLabel} numberOfLines={1}>
              {categoryMeta.label} · {formatIncidentDate(item.incidentDate)}
            </Text>
            <View style={styles.reporterGroup}>
              <Ionicons name="person-circle-outline" size={14} color={Colors.iconMuted} />
              <Text style={styles.reporterText} numberOfLines={1}>
                {item.ownerName}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>

      {onEditPress || onDeletePress ? (
        <View style={styles.ownerActionsBar}>
          <Badge label={statusMeta.label} tone={statusMeta.tone} icon={statusMeta.icon} />
          <View style={styles.ownerActionButtons}>
            {onEditPress ? (
              <Pressable
                onPress={() => onEditPress(item)}
                style={({ pressed }) => [styles.actionChip, pressed && styles.actionChipPressed]}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${item.title}`}
              >
                <Ionicons name="create-outline" size={15} color={Colors.primary} />
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
            ) : null}
            {onDeletePress ? (
              <Pressable
                onPress={() => onDeletePress(item)}
                style={({ pressed }) => [
                  styles.actionChip,
                  styles.deleteChip,
                  pressed && styles.actionChipPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.title}`}
              >
                <Ionicons name="trash-outline" size={15} color={Colors.dangerDark} />
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  cardBody: {
    flexDirection: 'row',
    padding: Spacing.md,
    gap: Spacing.md,
  },
  cardPressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  thumbnail: {
    width: 84,
    height: 94,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  timeText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
    flexShrink: 0,
  },
  title: {
    ...Typography.bodySemibold,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  metaText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: Spacing.sm,
  },
  categoryLabel: {
    ...Typography.micro,
    color: Colors.primary,
    flexShrink: 1,
  },
  reporterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  reporterText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  ownerActionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    gap: Spacing.sm,
  },
  ownerActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.primaryLight,
    gap: 4,
  },
  deleteChip: {
    backgroundColor: Colors.dangerLight,
  },
  actionChipPressed: {
    opacity: 0.75,
  },
  editText: {
    ...Typography.micro,
    color: Colors.primary,
  },
  deleteText: {
    ...Typography.micro,
    color: Colors.dangerDark,
  },
});
