import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  DAUST_CAMPUS_LOCATIONS,
  ITEM_STATUS_LIST,
  ITEM_STATUS_META,
} from '@/constants/categories';
import {
  getTodayIsoDate,
  getYesterdayIsoDate,
  isValidIsoDate,
} from '@/constants/dates';
import { BorderRadius, Colors, Spacing, Typography } from '@/constants/theme';
import { ItemCategory, ItemStatus, ItemType } from '@/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CategoryFilter } from '@/components/items/CategoryFilter';
import { ImagePickerField } from '@/components/items/ImagePickerField';

export interface ItemFormValues {
  title: string;
  description: string;
  category: ItemCategory;
  type: ItemType;
  location: string;
  incidentDate: string;
  status: ItemStatus;
  allowPhoneContact: boolean;
  imageAction: 'keep' | 'remove' | 'replace';
  localImageUri: string | null;
}

interface ItemFormProps {
  mode: 'create' | 'edit';
  initialValues?: Partial<{
    title: string;
    description: string;
    category: ItemCategory;
    type: ItemType;
    location: string;
    incidentDate: string;
    status: ItemStatus;
    allowPhoneContact: boolean;
    existingImageUrl: string | null;
  }>;
  isSubmitting: boolean;
  uploadProgress: number | null;
  submitError: string | null;
  onSubmit: (values: ItemFormValues) => Promise<void>;
}

interface FormErrors {
  title?: string;
  incidentDate?: string;
  location?: string;
}

export function ItemForm({
  mode,
  initialValues,
  isSubmitting,
  uploadProgress,
  submitError,
  onSubmit,
}: ItemFormProps) {
  const [type, setType] = useState<ItemType>(initialValues?.type ?? ItemType.LOST);
  const [title, setTitle] = useState<string>(initialValues?.title ?? '');
  const existingDescription = initialValues?.description ?? '';
  const [category, setCategory] = useState<ItemCategory>(
    initialValues?.category ?? ItemCategory.ELECTRONICS,
  );
  const [location, setLocation] = useState<string>(
    initialValues?.location ?? DAUST_CAMPUS_LOCATIONS[0],
  );
  const [incidentDate, setIncidentDate] = useState<string>(
    initialValues?.incidentDate ?? getTodayIsoDate(),
  );
  const [status, setStatus] = useState<ItemStatus>(
    initialValues?.status ?? ItemStatus.ACTIVE,
  );
  const [allowPhoneContact, setAllowPhoneContact] = useState<boolean>(
    initialValues?.allowPhoneContact ?? false,
  );

  const existingImageUrl = initialValues?.existingImageUrl ?? null;
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);
  const [imageAction, setImageAction] = useState<'keep' | 'remove' | 'replace'>('keep');
  const [errors, setErrors] = useState<FormErrors>({});

  const previewUri =
    imageAction === 'replace'
      ? localImageUri
      : imageAction === 'remove'
        ? null
        : existingImageUrl;

  const todayIso = getTodayIsoDate();
  const yesterdayIso = getYesterdayIsoDate();

  const clearError = (key: keyof FormErrors) => {
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleSubmitPress = async () => {
    const nextErrors: FormErrors = {};

    if (title.trim().length < 3) {
      nextErrors.title = 'Enter a descriptive title (at least 3 characters).';
    }
    if (!location.trim()) {
      nextErrors.location = 'Select a DAUST campus location.';
    }
    if (!isValidIsoDate(incidentDate.trim())) {
      nextErrors.incidentDate = 'Enter a valid date in YYYY-MM-DD format.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    await onSubmit({
      title: title.trim(),
      description: existingDescription.trim(),
      category,
      type,
      location,
      incidentDate: incidentDate.trim(),
      status,
      allowPhoneContact,
      imageAction,
      localImageUri,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {submitError ? (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle" size={18} color={Colors.dangerDark} />
            <Text style={styles.errorBannerText}>{submitError}</Text>
          </View>
        ) : null}

        {/* Lost / Found Type Selector */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>Listing Type</Text>
          <View style={styles.typeSwitcher}>
            <Pressable
              disabled={isSubmitting}
              onPress={() => setType(ItemType.LOST)}
              style={[
                styles.typeOption,
                type === ItemType.LOST && styles.typeOptionLostActive,
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color={type === ItemType.LOST ? Colors.warningDark : Colors.textSecondary}
              />
              <Text
                style={[
                  styles.typeLabel,
                  type === ItemType.LOST && { color: Colors.warningDark, fontWeight: '700' },
                ]}
              >
                Lost Item
              </Text>
            </Pressable>

            <Pressable
              disabled={isSubmitting}
              onPress={() => setType(ItemType.FOUND)}
              style={[
                styles.typeOption,
                type === ItemType.FOUND && styles.typeOptionFoundActive,
              ]}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={type === ItemType.FOUND ? Colors.successDark : Colors.textSecondary}
              />
              <Text
                style={[
                  styles.typeLabel,
                  type === ItemType.FOUND && { color: Colors.successDark, fontWeight: '700' },
                ]}
              >
                Found Item
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Photograph Picker */}
        <View style={styles.section}>
          <ImagePickerField
            previewUri={previewUri}
            onSelectLocalImage={(uri) => {
              setLocalImageUri(uri);
              setImageAction('replace');
            }}
            onRemoveImage={() => {
              setLocalImageUri(null);
              setImageAction('remove');
            }}
            uploadProgress={uploadProgress}
            disabled={isSubmitting}
          />
        </View>

        {/* Title */}
        <View style={styles.section}>
          <Input
            label="Item Title"
            icon="pricetag-outline"
            placeholder={
              type === ItemType.LOST
                ? 'e.g. Black Sony Headphones in Case'
                : 'e.g. Silver MacBook Charger (67W)'
            }
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              clearError('title');
            }}
            editable={!isSubmitting}
            error={errors.title}
          />
        </View>

        {/* Category */}
        <View style={styles.categorySection}>
          <Text style={styles.paddedLabel}>Category</Text>
          <CategoryFilter
            selected={category}
            onSelect={(value) => {
              if (value !== 'ALL') setCategory(value);
            }}
            includeAll={false}
          />
        </View>

        {/* Campus Location */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>DAUST Campus Location</Text>
          <View style={styles.chipWrap}>
            {DAUST_CAMPUS_LOCATIONS.map((place) => {
              const selected = location === place;
              return (
                <Pressable
                  key={place}
                  disabled={isSubmitting}
                  onPress={() => {
                    setLocation(place);
                    clearError('location');
                  }}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Ionicons
                    name="location-outline"
                    size={14}
                    color={selected ? Colors.textInverse : Colors.textSecondary}
                  />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {place}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {errors.location ? <Text style={styles.fieldError}>{errors.location}</Text> : null}
        </View>

        {/* Incident Date */}
        <View style={styles.section}>
          <View style={styles.dateHeaderRow}>
            <Text style={styles.fieldLabel}>
              {type === ItemType.LOST ? 'Date Lost' : 'Date Found'}
            </Text>
            <View style={styles.datePresets}>
              <Pressable
                disabled={isSubmitting}
                onPress={() => {
                  setIncidentDate(todayIso);
                  clearError('incidentDate');
                }}
                style={[
                  styles.presetChip,
                  incidentDate === todayIso && styles.presetChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    incidentDate === todayIso && styles.presetTextActive,
                  ]}
                >
                  Today
                </Text>
              </Pressable>
              <Pressable
                disabled={isSubmitting}
                onPress={() => {
                  setIncidentDate(yesterdayIso);
                  clearError('incidentDate');
                }}
                style={[
                  styles.presetChip,
                  incidentDate === yesterdayIso && styles.presetChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    incidentDate === yesterdayIso && styles.presetTextActive,
                  ]}
                >
                  Yesterday
                </Text>
              </Pressable>
            </View>
          </View>

          <Input
            icon="calendar-outline"
            placeholder="YYYY-MM-DD"
            value={incidentDate}
            onChangeText={(text) => {
              setIncidentDate(text);
              clearError('incidentDate');
            }}
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            editable={!isSubmitting}
            error={errors.incidentDate}
            helperText="Use YYYY-MM-DD format or tap Today / Yesterday."
          />
        </View>

        {/* Status selector (Edit mode only) */}
        {mode === 'edit' ? (
          <View style={styles.section}>
            <Text style={styles.fieldLabel}>Publication Status</Text>
            <View style={styles.chipWrap}>
              {ITEM_STATUS_LIST.map((itemStatus) => {
                const selected = status === itemStatus;
                const meta = ITEM_STATUS_META[itemStatus];
                return (
                  <Pressable
                    key={itemStatus}
                    disabled={isSubmitting}
                    onPress={() => setStatus(itemStatus)}
                    style={[styles.chip, selected && styles.chipSelected]}
                  >
                    <Ionicons
                      name={meta.icon}
                      size={14}
                      color={selected ? Colors.textInverse : Colors.textSecondary}
                    />
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Optional Phone Contact Preference */}
        <View style={styles.section}>
          <View style={styles.switchCard}>
            <View style={styles.switchTextBlock}>
              <Text style={styles.switchTitle}>Allow private phone contact requests</Text>
              <Text style={styles.switchSubtitle}>
                Optional. Your phone number is never shown publicly — it can only be shared with your explicit consent during recovery chat.
              </Text>
            </View>
            <Switch
              value={allowPhoneContact}
              onValueChange={setAllowPhoneContact}
              disabled={isSubmitting}
              trackColor={{ false: Colors.border, true: Colors.primaryBorder }}
              thumbColor={allowPhoneContact ? Colors.primary : Colors.surface}
            />
          </View>
        </View>

        <View style={styles.privacyNotice}>
          <Ionicons name="shield-checkmark-outline" size={18} color={Colors.successDark} />
          <Text style={styles.privacyNoticeText}>
            Privacy enforced: FindIt never publishes your phone number on Lost or Found listings.
          </Text>
        </View>

        <View style={styles.section}>
          <Button
            title={
              mode === 'edit'
                ? 'Save Publication Changes'
                : type === ItemType.LOST
                  ? 'Publish Lost Item'
                  : 'Publish Found Item'
            }
            icon={mode === 'edit' ? 'checkmark-outline' : 'send-outline'}
            size="lg"
            loading={isSubmitting}
            disabled={isSubmitting}
            fullWidth
            onPress={handleSubmitPress}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: Spacing.base,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginHorizontal: Spacing.base,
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
  section: {
    paddingHorizontal: Spacing.base,
    gap: Spacing.sm,
  },
  categorySection: {
    gap: Spacing.sm,
  },
  fieldLabel: {
    ...Typography.captionSemibold,
    color: Colors.textPrimary,
  },
  paddedLabel: {
    ...Typography.captionSemibold,
    color: Colors.textPrimary,
    paddingHorizontal: Spacing.base,
  },
  fieldError: {
    ...Typography.caption,
    color: Colors.danger,
  },
  typeSwitcher: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 4,
    gap: 6,
  },
  typeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: BorderRadius.sm,
    gap: 6,
  },
  typeOptionLostActive: {
    backgroundColor: Colors.warningLight,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  typeOptionFoundActive: {
    backgroundColor: Colors.successLight,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  typeLabel: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    ...Typography.captionMedium,
    color: Colors.textSecondary,
  },
  chipTextSelected: {
    color: Colors.textInverse,
    fontWeight: '600',
  },
  dateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  datePresets: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  presetChipActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primaryBorder,
  },
  presetText: {
    ...Typography.micro,
    color: Colors.textSecondary,
  },
  presetTextActive: {
    color: Colors.primary,
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  switchTextBlock: {
    flex: 1,
    gap: 3,
  },
  switchTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  switchSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginHorizontal: Spacing.base,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.successLight,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    gap: Spacing.sm,
  },
  privacyNoticeText: {
    ...Typography.caption,
    color: Colors.successDark,
    flex: 1,
  },
});
