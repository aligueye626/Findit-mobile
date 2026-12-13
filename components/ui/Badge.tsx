import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Typography } from '@/constants/theme';

export type BadgeTone = 'lost' | 'found' | 'success' | 'warning' | 'danger' | 'primary' | 'neutral';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: keyof typeof Ionicons.glyphMap;
  size?: 'sm' | 'md';
}

const TONE_MAP: Record<BadgeTone, { bg: string; text: string; border: string }> = {
  lost: {
    bg: Colors.warningLight,
    text: Colors.warningDark,
    border: Colors.warningBorder,
  },
  found: {
    bg: Colors.successLight,
    text: Colors.successDark,
    border: Colors.successBorder,
  },
  success: {
    bg: Colors.successLight,
    text: Colors.successDark,
    border: Colors.successBorder,
  },
  warning: {
    bg: Colors.warningLight,
    text: Colors.warningDark,
    border: Colors.warningBorder,
  },
  danger: {
    bg: Colors.dangerLight,
    text: Colors.dangerDark,
    border: Colors.dangerBorder,
  },
  primary: {
    bg: Colors.primaryLight,
    text: Colors.primary,
    border: Colors.primaryBorder,
  },
  neutral: {
    bg: Colors.surfaceSubtle,
    text: Colors.textSecondary,
    border: Colors.border,
  },
};

export function Badge({ label, tone = 'neutral', icon, size = 'sm' }: BadgeProps) {
  const palette = TONE_MAP[tone];

  return (
    <View
      style={[
        styles.badge,
        size === 'md' && styles.badgeMd,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={size === 'md' ? 13 : 11} color={palette.text} />
      ) : null}
      <Text
        style={[
          size === 'md' ? Typography.captionSemibold : Typography.micro,
          { color: palette.text },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    gap: 4,
  },
  badgeMd: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
