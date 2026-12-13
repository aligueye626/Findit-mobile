import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Shadows, Spacing } from '@/constants/theme';

interface SearchBarProps {
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  /**
   * When provided, renders as a pressable search trigger (ideal for the Home screen
   * that navigates directly into the Search tab).
   */
  onPress?: () => void;
  autoFocus?: boolean;
}

export function SearchBar({
  value = '',
  onChangeText,
  placeholder = 'Search lost or found items...',
  onPress,
  autoFocus = false,
}: SearchBarProps) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="search"
        style={({ pressed }) => [styles.container, Shadows.sm, pressed && styles.pressed]}
      >
        <Ionicons name="search-outline" size={20} color={Colors.textMuted} />
        <Text style={styles.placeholderText} numberOfLines={1}>
          {placeholder}
        </Text>
        <View style={styles.filterHint}>
          <Ionicons name="options-outline" size={16} color={Colors.primary} />
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.container, Shadows.sm]}>
      <Ionicons name="search-outline" size={20} color={Colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Colors.iconMuted}
        autoFocus={autoFocus}
        returnKeyType="search"
        clearButtonMode="never"
        style={styles.input}
      />
      {value.length > 0 && onChangeText ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          style={styles.clearBtn}
        >
          <Ionicons name="close-circle" size={18} color={Colors.iconMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    paddingHorizontal: 14,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  pressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    paddingVertical: 8,
  },
  placeholderText: {
    flex: 1,
    fontSize: 15,
    color: Colors.iconMuted,
  },
  filterHint: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtn: {
    padding: 2,
  },
});
