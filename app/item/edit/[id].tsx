import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  EmptyState,
  ItemForm,
  LoadingState,
  ScreenHeader,
  type ItemFormValues,
} from '@/components';
import { Colors, Spacing } from '@/constants/theme';
import { useAuth, useItemById } from '@/hooks';
import { getItemErrorMessage, itemService } from '@/services/itemService';

export default function EditItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, isAdmin } = useAuth();
  const { item, isLoading, error, refresh } = useItemById(id);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Edit Publication" showBack />
        <LoadingState message="Loading listing details..." />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Edit Publication" showBack />
        <View style={styles.centerWrap}>
          <EmptyState
            icon="cloud-offline-outline"
            title="Unable to load listing"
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
        <ScreenHeader title="Edit Publication" showBack />
        <View style={styles.centerWrap}>
          <EmptyState
            icon="alert-circle-outline"
            title="Listing not found"
            description="This item may have already been deleted."
            actionLabel="Go Back"
            onActionPress={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const canModify = Boolean(user && (item.ownerId === user.uid || isAdmin));

  if (!canModify) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScreenHeader title="Edit Publication" showBack />
        <View style={styles.centerWrap}>
          <EmptyState
            icon="lock-closed-outline"
            title="Permission Denied"
            description="Only the publication owner or an authorized administrator can edit this listing."
            actionLabel="Go Back"
            onActionPress={() => router.back()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const handleSubmit = async (values: ItemFormValues) => {
    if (!user) return;

    setSubmitError(null);
    setIsSubmitting(true);
    setUploadProgress(values.imageAction === 'replace' && values.localImageUri ? 0 : null);

    try {
      await itemService.updateItem({
        existingItem: item,
        editorId: user.uid,
        isAdmin,
        input: {
          title: values.title,
          description: values.description,
          category: values.category,
          type: values.type,
          location: values.location,
          incidentDate: values.incidentDate,
          status: values.status,
          allowPhoneContact: values.allowPhoneContact,
          imageAction: values.imageAction,
          newLocalImageUri: values.localImageUri,
        },
        onUploadProgress: (pct) => setUploadProgress(pct),
      });

      router.back();
    } catch (err) {
      setSubmitError(getItemErrorMessage(err));
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Edit Publication"
        subtitle={item.title}
        showBack
      />
      <ItemForm
        mode="edit"
        initialValues={{
          title: item.title,
          description: item.description,
          category: item.category,
          type: item.type,
          location: item.location,
          incidentDate: item.incidentDate,
          status: item.status,
          allowPhoneContact: item.allowPhoneContact,
          existingImageUrl: item.imageUrl,
        }}
        isSubmitting={isSubmitting}
        uploadProgress={uploadProgress}
        submitError={submitError}
        onSubmit={handleSubmit}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerWrap: {
    flex: 1,
    padding: Spacing.base,
    justifyContent: 'center',
  },
});
