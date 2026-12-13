import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { validateImageFileSize } from '@/services/storageService';
import { Button } from '@/components/ui/Button';

interface ImagePickerFieldProps {
  previewUri: string | null;
  onSelectLocalImage: (uri: string) => void;
  onRemoveImage: () => void;
  uploadProgress: number | null;
  disabled?: boolean;
}

export function ImagePickerField({
  previewUri,
  onSelectLocalImage,
  onRemoveImage,
  uploadProgress,
  disabled = false,
}: ImagePickerFieldProps) {
  const [pickerError, setPickerError] = useState<string | null>(null);

  const promptSettingsAlert = (permissionName: string) => {
    Alert.alert(
      `${permissionName} Access Required`,
      `Please allow FindIt to access your ${permissionName.toLowerCase()} in your device settings to attach item photos.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ],
    );
  };

  const handleAssetSelection = (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled || !result.assets || result.assets.length === 0) {
      return;
    }

    const asset = result.assets[0];
    try {
      validateImageFileSize(asset.fileSize);
      setPickerError(null);
      onSelectLocalImage(asset.uri);
    } catch (error) {
      setPickerError(
        error instanceof Error ? error.message : 'Selected image exceeds the 5 MB limit.',
      );
    }
  };

  const handleTakePhoto = async () => {
    setPickerError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) {
        promptSettingsAlert('Camera');
      } else {
        setPickerError('Camera permission is required to take a photo.');
      }
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.75,
    });

    handleAssetSelection(result);
  };

  const handleChooseFromLibrary = async () => {
    setPickerError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) {
        promptSettingsAlert('Photo Library');
      } else {
        setPickerError('Photo library permission is required to choose an image.');
      }
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.75,
    });

    handleAssetSelection(result);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>Photograph</Text>
        <Text style={styles.optionalTag}>Optional · Max 5 MB</Text>
      </View>

      {previewUri ? (
        <View style={styles.previewCard}>
          <Image
            source={{ uri: previewUri }}
            style={styles.previewImage}
            contentFit="cover"
            transition={200}
          />

          {uploadProgress !== null ? (
            <View style={styles.progressOverlay}>
              <Text style={styles.progressText}>Uploading photo... {uploadProgress}%</Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${uploadProgress}%` }]} />
              </View>
            </View>
          ) : null}

          <View style={styles.previewActions}>
            <Button
              title="Camera"
              icon="camera-outline"
              variant="outline"
              size="sm"
              disabled={disabled}
              style={styles.actionBtn}
              onPress={handleTakePhoto}
            />
            <Button
              title="Replace"
              icon="images-outline"
              variant="outline"
              size="sm"
              disabled={disabled}
              style={styles.actionBtn}
              onPress={handleChooseFromLibrary}
            />
            <Pressable
              onPress={() => {
                setPickerError(null);
                onRemoveImage();
              }}
              disabled={disabled}
              style={({ pressed }) => [
                styles.removeBtn,
                pressed && styles.removeBtnPressed,
                disabled && styles.disabled,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
            >
              <Ionicons name="trash-outline" size={18} color={Colors.dangerDark} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="camera-outline" size={26} color={Colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Attach an item photo</Text>
          <Text style={styles.emptySubtitle}>
            Clear photos help DAUST students identify lost or found belongings faster.
          </Text>
          <View style={styles.pickerButtonsRow}>
            <Button
              title="Take Photo"
              icon="camera-outline"
              variant="primary"
              size="sm"
              disabled={disabled}
              style={styles.pickerBtn}
              onPress={handleTakePhoto}
            />
            <Button
              title="Photo Library"
              icon="images-outline"
              variant="secondary"
              size="sm"
              disabled={disabled}
              style={styles.pickerBtn}
              onPress={handleChooseFromLibrary}
            />
          </View>
        </View>
      )}

      {pickerError ? <Text style={styles.errorText}>{pickerError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 8,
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
  emptyBox: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primaryBorder,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    gap: 6,
  },
  emptyIconCircle: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    ...Typography.bodySemibold,
    color: Colors.primaryDark,
  },
  emptySubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    textAlign: 'center',
    maxWidth: 280,
    marginBottom: Spacing.xs,
  },
  pickerButtonsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    width: '100%',
    marginTop: 4,
  },
  pickerBtn: {
    flex: 1,
  },
  previewCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 210,
    backgroundColor: Colors.surfaceSubtle,
  },
  progressOverlay: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primaryLight,
    gap: 6,
  },
  progressText: {
    ...Typography.captionSemibold,
    color: Colors.primaryDark,
  },
  progressTrack: {
    height: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primaryBorder,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  previewActions: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  removeBtn: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.dangerLight,
    borderWidth: 1,
    borderColor: Colors.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnPressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.5,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.danger,
  },
});
