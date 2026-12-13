import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';

interface InputProps extends TextInputProps {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  error?: string;
  helperText?: string;
  isPassword?: boolean;
  optional?: boolean;
}

export function Input({
  label,
  icon,
  error,
  helperText,
  isPassword = false,
  optional = false,
  multiline,
  style,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [hidePassword, setHidePassword] = useState(isPassword);

  const borderColor = error
    ? Colors.danger
    : isFocused
      ? Colors.primary
      : Colors.border;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{label}</Text>
          {optional ? <Text style={styles.optionalTag}>Optional</Text> : null}
        </View>
      ) : null}

      <View
        style={[
          styles.inputContainer,
          multiline && styles.multilineContainer,
          { borderColor },
          isFocused && !error && styles.focusedContainer,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={18}
            color={error ? Colors.danger : isFocused ? Colors.primary : Colors.iconMuted}
            style={multiline ? styles.multilineIcon : undefined}
          />
        ) : null}

        <TextInput
          style={[styles.input, multiline && styles.multilineInput, style]}
          placeholderTextColor={Colors.iconMuted}
          secureTextEntry={isPassword ? hidePassword : rest.secureTextEntry}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />

        {isPassword ? (
          <Pressable
            onPress={() => setHidePassword((prev) => !prev)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidePassword ? 'Show password' : 'Hide password'}
          >
            <Ionicons
              name={hidePassword ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={Colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    ...Typography.captionSemibold,
    color: Colors.textPrimary,
  },
  optionalTag: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  focusedContainer: {
    backgroundColor: Colors.surface,
  },
  multilineContainer: {
    minHeight: 108,
    alignItems: 'flex-start',
    paddingVertical: Spacing.md,
  },
  multilineIcon: {
    marginTop: 2,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    paddingVertical: 10,
  },
  multilineInput: {
    minHeight: 84,
    paddingVertical: 0,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.danger,
  },
  helperText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
});
