import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';

interface FindItLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  centered?: boolean;
}

export function FindItLogo({
  size = 'md',
  showSubtitle = false,
  centered = false,
}: FindItLogoProps) {
  const iconBoxSize = size === 'sm' ? 34 : size === 'lg' ? 56 : 42;
  const iconSize = size === 'sm' ? 18 : size === 'lg' ? 30 : 22;
  const wordmarkSize = size === 'sm' ? 20 : size === 'lg' ? 30 : 24;

  return (
    <View style={[styles.container, centered && styles.centered]}>
      <View style={styles.brandRow}>
        <View
          style={[
            styles.iconBox,
            {
              width: iconBoxSize,
              height: iconBoxSize,
              borderRadius: size === 'lg' ? BorderRadius.lg : BorderRadius.md,
            },
          ]}
        >
          <Ionicons name="compass" size={iconSize} color={Colors.textInverse} />
        </View>
        <View style={styles.textGroup}>
          <Text style={[styles.wordmark, { fontSize: wordmarkSize }]}>
            Find<Text style={styles.wordmarkAccent}>It</Text>
          </Text>
          {size === 'sm' ? (
            <Text style={styles.campusTag}>DAUST</Text>
          ) : null}
        </View>
      </View>

      {showSubtitle ? (
        <Text style={[styles.subtitle, centered && styles.subtitleCentered]}>
          DAUST Campus Lost & Found
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
  },
  centered: {
    alignItems: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBox: {
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  wordmark: {
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  wordmarkAccent: {
    color: Colors.primary,
  },
  campusTag: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    overflow: 'hidden',
    letterSpacing: 0.4,
  },
  subtitle: {
    marginTop: Spacing.xs,
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  subtitleCentered: {
    textAlign: 'center',
  },
});
