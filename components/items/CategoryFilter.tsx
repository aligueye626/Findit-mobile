import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ITEM_CATEGORIES } from '@/constants/categories';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import type { ItemCategory } from '@/types';

interface CategoryFilterProps {
  selected: ItemCategory | 'ALL';
  onSelect: (category: ItemCategory | 'ALL') => void;
  includeAll?: boolean;
}

export function CategoryFilter({
  selected,
  onSelect,
  includeAll = true,
}: CategoryFilterProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      {includeAll ? (
        <Pressable
          onPress={() => onSelect('ALL')}
          style={[styles.chip, selected === 'ALL' && styles.chipActive]}
        >
          <Ionicons
            name="grid-outline"
            size={15}
            color={selected === 'ALL' ? Colors.textInverse : Colors.textSecondary}
          />
          <Text style={[styles.chipText, selected === 'ALL' && styles.chipTextActive]}>
            All
          </Text>
        </Pressable>
      ) : null}

      {ITEM_CATEGORIES.map((category) => {
        const isActive = selected === category.id;
        return (
          <Pressable
            key={category.id}
            onPress={() => onSelect(category.id)}
            style={[styles.chip, isActive && styles.chipActive]}
          >
            <Ionicons
              name={category.icon}
              size={15}
              color={isActive ? Colors.textInverse : Colors.textSecondary}
            />
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
              {category.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

interface CategoryShortcutsProps {
  onSelectCategory: (category: ItemCategory) => void;
}

export function CategoryShortcuts({ onSelectCategory }: CategoryShortcutsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.shortcutRow}
    >
      {ITEM_CATEGORIES.map((category) => (
        <Pressable
          key={category.id}
          onPress={() => onSelectCategory(category.id)}
          style={({ pressed }) => [
            styles.shortcutCard,
            Shadows.sm,
            pressed && styles.shortcutCardPressed,
          ]}
        >
          <View style={[styles.shortcutIconCircle, { backgroundColor: category.tintBg }]}>
            <Ionicons name={category.icon} size={22} color={category.tintColor} />
          </View>
          <Text style={styles.shortcutLabel} numberOfLines={1}>
            {category.shortLabel}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  chipTextActive: {
    color: Colors.textInverse,
    fontWeight: '600',
  },
  shortcutRow: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.md,
    paddingVertical: 4,
  },
  shortcutCard: {
    width: 84,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  shortcutCardPressed: {
    transform: [{ scale: 0.97 }],
    backgroundColor: Colors.surfaceSubtle,
  },
  shortcutIconCircle: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutLabel: {
    ...Typography.micro,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
});
