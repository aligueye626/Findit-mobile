import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { ItemForm, ScreenHeader, type ItemFormValues } from '@/components';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/hooks';
import { getItemErrorMessage, itemService } from '@/services/itemService';
import { ItemType } from '@/types';

export default function CreateItemScreen() {
  const params = useLocalSearchParams<{ type?: string }>();
  const { user } = useAuth();

  const initialType: ItemType =
    params.type?.toUpperCase() === ItemType.FOUND ? ItemType.FOUND : ItemType.LOST;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (values: ItemFormValues) => {
    if (!user) {
      setSubmitError('You must be signed in to publish an item.');
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);
    setUploadProgress(values.localImageUri ? 0 : null);

    try {
      const created = await itemService.createItem({
        ownerId: user.uid,
        ownerName: user.fullName,
        ownerDepartment: user.department ?? null,
        input: {
          title: values.title,
          description: values.description,
          category: values.category,
          type: values.type,
          location: values.location,
          incidentDate: values.incidentDate,
          localImageUri: values.imageAction === 'replace' ? values.localImageUri : null,
          allowPhoneContact: values.allowPhoneContact,
        },
        onUploadProgress: (pct) => setUploadProgress(pct),
      });

      router.replace({ pathname: '/item/[id]', params: { id: created.id } });
    } catch (error) {
      setSubmitError(getItemErrorMessage(error));
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader
        title="Publish Campus Item"
        subtitle="DAUST Lost & Found"
        showBack
      />
      <ItemForm
        mode="create"
        initialValues={{ type: initialType }}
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
});
