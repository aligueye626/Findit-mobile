import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'success'
  | 'warning'
  | 'danger';

export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}

const VARIANT_STYLES: Record<
  ButtonVariant,
  { bg: string; pressedBg: string; text: string; border?: string }
> = {
  primary: {
    bg: Colors.primary,
    pressedBg: Colors.primaryDark,
    text: Colors.textInverse,
  },
  secondary: {
    bg: Colors.primaryLight,
    pressedBg: '#DBEAFE',
    text: Colors.primary,
  },
  outline: {
    bg: Colors.surface,
    pressedBg: Colors.surfaceSubtle,
    text: Colors.textPrimary,
    border: Colors.border,
  },
  ghost: {
    bg: 'transparent',
    pressedBg: Colors.surfaceSubtle,
    text: Colors.primary,
  },
  success: {
    bg: Colors.success,
    pressedBg: Colors.successDark,
    text: Colors.textInverse,
  },
  warning: {
    bg: Colors.warning,
    pressedBg: Colors.warningDark,
    text: Colors.textInverse,
  },
  danger: {
    bg: Colors.danger,
    pressedBg: Colors.dangerDark,
    text: Colors.textInverse,
  },
};

const SIZE_STYLES: Record<
  ButtonSize,
  { height: number; paddingHorizontal: number; fontSize: number; iconSize: number }
> = {
  sm: { height: 38, paddingHorizontal: 14, fontSize: 13, iconSize: 16 },
  md: { height: 48, paddingHorizontal: 18, fontSize: 15, iconSize: 18 },
  lg: { height: 54, paddingHorizontal: 22, fontSize: 16, iconSize: 20 },
};

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  rightIcon,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}: ButtonProps) {
  const palette = VARIANT_STYLES[variant];
  const metrics = SIZE_STYLES[size];
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: metrics.height,
          paddingHorizontal: metrics.paddingHorizontal,
          backgroundColor: pressed && !isDisabled ? palette.pressedBg : palette.bg,
          borderColor: palette.border ?? 'transparent',
          borderWidth: palette.border ? 1 : 0,
        },
        fullWidth && styles.fullWidth,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <>
          {icon ? (
            <Ionicons name={icon} size={metrics.iconSize} color={palette.text} />
          ) : null}
          <Text
            style={[
              styles.label,
              { color: palette.text, fontSize: metrics.fontSize },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {rightIcon ? (
            <Ionicons name={rightIcon} size={metrics.iconSize} color={palette.text} />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.55,
  },
  label: {
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
