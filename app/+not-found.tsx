import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { EmptyState, ScreenHeader } from '@/components';
import { Colors, Spacing } from '@/constants/theme';

export default function NotFoundScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScreenHeader title="Page Not Found" showBack />
      <View style={styles.content}>
        <EmptyState
          icon="compass-outline"
          title="We couldn't find that screen"
          description="The link you followed doesn't match an active page in FindIt."
          actionLabel="Go to Home"
          onActionPress={() => router.replace('/(tabs)')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flex: 1,
    padding: Spacing.base,
    justifyContent: 'center',
  },
});
