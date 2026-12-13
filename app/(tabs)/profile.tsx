import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Input } from '@/components';
import { BorderRadius, Colors, Shadows, Spacing, Typography } from '@/constants/theme';
import { useAuth, useChat, useClaims, useNotifications } from '@/hooks';
import { getAuthErrorMessage } from '@/services/authService';

interface ProfileRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  onPress: () => void;
  isLast?: boolean;
}

function ProfileRow({
  icon,
  iconBg,
  iconColor,
  title,
  subtitle,
  badgeText,
  onPress,
  isLast = false,
}: ProfileRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        !isLast && styles.menuRowBorder,
        pressed && styles.menuRowPressed,
      ]}
      accessibilityRole="button"
    >
      <View style={[styles.menuIconBox, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={19} color={iconColor} />
      </View>
      <View style={styles.menuTextBlock}>
        <Text style={styles.menuTitle}>{title}</Text>
        {subtitle ? <Text style={styles.menuSubtitle}>{subtitle}</Text> : null}
      </View>
      {badgeText ? <Badge label={badgeText} tone="primary" /> : null}
      <Ionicons name="chevron-forward" size={18} color={Colors.iconMuted} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { user, isAdmin, logout, updateProfile } = useAuth();
  const { unreadCount } = useNotifications();
  const { pendingReceivedCount } = useClaims(user?.uid);
  const { totalUnreadCount: unreadChatsCount } = useChat(user?.uid);

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [fullNameDraft, setFullNameDraft] = useState('');
  const [departmentDraft, setDepartmentDraft] = useState('');
  const [phoneDraft, setPhoneDraft] = useState('');
  const [allowPhoneRequestsDraft, setAllowPhoneRequestsDraft] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const displayName = user?.fullName ?? 'DAUST Member';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const openEditModal = () => {
    setFullNameDraft(user?.fullName ?? '');
    setDepartmentDraft(user?.department ?? '');
    setPhoneDraft(user?.phoneNumber ?? '');
    setAllowPhoneRequestsDraft(user?.allowPhoneShareRequests ?? false);
    setSaveError(null);
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (fullNameDraft.trim().length < 2) {
      setSaveError('Please enter your full name.');
      return;
    }

    setSaveError(null);
    setIsSaving(true);
    try {
      await updateProfile({
        fullName: fullNameDraft.trim(),
        department: departmentDraft.trim() || null,
        phoneNumber: phoneDraft.trim() || null,
        allowPhoneShareRequests: allowPhoneRequestsDraft,
      });
      setEditModalVisible(false);
    } catch (err) {
      setSaveError(getAuthErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      setIsLoggingOut(false);
      Alert.alert('Sign Out Failed', getAuthErrorMessage(err));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Profile</Text>
          <Button
            title="Edit"
            icon="create-outline"
            variant="secondary"
            size="sm"
            onPress={openEditModal}
          />
        </View>

        {/* Identity Card */}
        <View style={[styles.profileCard, Shadows.sm]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {displayName}
              </Text>
              <Badge
                label={isAdmin ? 'Admin' : 'Student'}
                tone={isAdmin ? 'warning' : 'primary'}
              />
            </View>
            <Text style={styles.userEmail} numberOfLines={1}>
              {user?.email ?? ''}
            </Text>
            <Text style={styles.userMeta}>
              {user?.department || 'DAUST Campus Member'}
            </Text>
          </View>
        </View>

        {/* Privacy Protection Highlight */}
        <View style={[styles.privacyCard, Shadows.sm]}>
          <View style={styles.privacyHeader}>
            <Ionicons name="shield-checkmark" size={20} color={Colors.successDark} />
            <Text style={styles.privacyTitle}>Privacy & Phone Protection</Text>
          </View>
          <Text style={styles.privacyBody}>
            {user?.phoneNumber
              ? `Private phone on file (${user.phoneNumber}). It is hidden from public listings and only shared inside an approved chat with your explicit consent.`
              : 'No private phone number added yet. Adding one is optional and it is never visible on public listings.'}
          </Text>
          <View style={styles.privacyStatusRow}>
            <Badge label="Hidden from Public Listings" tone="success" icon="lock-closed" />
          </View>
        </View>

        {/* Activity Section */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ACTIVITY & COMMUNICATION</Text>
          <View style={[styles.menuCard, Shadows.sm]}>
            <ProfileRow
              icon="hand-left-outline"
              iconBg={Colors.primaryLight}
              iconColor={Colors.primary}
              title="Claims & Recovery Requests"
              subtitle="Track submitted and received claims"
              badgeText={pendingReceivedCount > 0 ? `${pendingReceivedCount} pending` : undefined}
              onPress={() => router.push('/claims')}
            />
            <ProfileRow
              icon="chatbubbles-outline"
              iconBg={Colors.successLight}
              iconColor={Colors.successDark}
              title="Private Messages"
              subtitle="Participant-only handoff chats"
              badgeText={unreadChatsCount > 0 ? `${unreadChatsCount} unread` : undefined}
              onPress={() => router.push('/chat')}
            />
            <ProfileRow
              icon="notifications-outline"
              iconBg={Colors.warningLight}
              iconColor={Colors.warningDark}
              title="Notifications"
              subtitle="Claim updates and campus alerts"
              badgeText={unreadCount > 0 ? `${unreadCount} new` : undefined}
              onPress={() => router.push('/notifications')}
            />
            <ProfileRow
              icon="add-circle-outline"
              iconBg="#F5F3FF"
              iconColor="#7C3AED"
              title="Create New Listing"
              subtitle="Report a lost or found campus item"
              onPress={() => router.push('/item/create')}
              isLast
            />
          </View>
        </View>

        {/* Administration Section */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>CAMPUS MODERATION</Text>
          <View style={[styles.menuCard, Shadows.sm]}>
            <ProfileRow
              icon="shield-outline"
              iconBg={isAdmin ? Colors.warningLight : Colors.surfaceSubtle}
              iconColor={isAdmin ? Colors.warningDark : Colors.textPrimary}
              title="Admin Dashboard"
              subtitle={
                isAdmin
                  ? 'Verified administrator access active'
                  : 'Restricted to verified DAUST admin account'
              }
              badgeText={isAdmin ? 'Admin' : undefined}
              onPress={() => router.push('/admin')}
              isLast
            />
          </View>
        </View>

        {/* Sign Out */}
        <View style={styles.signOutBlock}>
          <Button
            title="Sign Out"
            icon="log-out-outline"
            variant="outline"
            size="md"
            loading={isLoggingOut}
            disabled={isLoggingOut}
            fullWidth
            onPress={handleLogout}
          />
          <Text style={styles.versionText}>FindIt v1.0.0 · DAUST</Text>
        </View>
      </ScrollView>

      {/* Permitted Profile Fields Editor Modal */}
      <Modal
        visible={editModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <Pressable onPress={() => setEditModalVisible(false)} hitSlop={10}>
              <Ionicons name="close" size={24} color={Colors.textPrimary} />
            </Pressable>
          </View>

          <KeyboardAvoidingView
            style={styles.modalFlex}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            {saveError ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color={Colors.dangerDark} />
                <Text style={styles.errorBannerText}>{saveError}</Text>
              </View>
            ) : null}

            <Input
              label="Full Name"
              icon="person-outline"
              value={fullNameDraft}
              onChangeText={setFullNameDraft}
              editable={!isSaving}
            />

            <Input
              label="Department / Major"
              icon="school-outline"
              placeholder="e.g. Computer Science"
              value={departmentDraft}
              onChangeText={setDepartmentDraft}
              editable={!isSaving}
              optional
            />

            <Input
              label="Private Phone Number"
              icon="call-outline"
              placeholder="+221 77 000 00 00"
              value={phoneDraft}
              onChangeText={setPhoneDraft}
              keyboardType="phone-pad"
              editable={!isSaving}
              optional
              helperText="Stored privately in your profile. Never shown on public item listings."
            />

            <View style={styles.switchRow}>
              <View style={styles.switchTextBlock}>
                <Text style={styles.switchTitle}>Allow private phone requests</Text>
                <Text style={styles.switchSubtitle}>
                  Let approved claim participants ask for your phone inside private chat (still requires your consent).
                </Text>
              </View>
              <Switch
                value={allowPhoneRequestsDraft}
                onValueChange={setAllowPhoneRequestsDraft}
                trackColor={{ false: Colors.border, true: Colors.primaryBorder }}
                thumbColor={allowPhoneRequestsDraft ? Colors.primary : Colors.surface}
              />
            </View>

            <View style={styles.modalActions}>
              <Button
                title="Save Changes"
                onPress={handleSaveProfile}
                loading={isSaving}
                disabled={isSaving}
                size="lg"
                fullWidth
              />
              <Button
                title="Cancel"
                variant="ghost"
                size="md"
                fullWidth
                disabled={isSaving}
                onPress={() => setEditModalVisible(false)}
              />
            </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.base,
    gap: Spacing.md,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textInverse,
  },
  profileInfo: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  userName: {
    ...Typography.h3,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  userEmail: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  userMeta: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  privacyCard: {
    backgroundColor: Colors.successLight,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  privacyTitle: {
    ...Typography.bodySemibold,
    color: Colors.successDark,
  },
  privacyBody: {
    ...Typography.caption,
    color: Colors.successDark,
    lineHeight: 19,
  },
  privacyStatusRow: {
    marginTop: 2,
  },
  section: {
    gap: Spacing.sm,
  },
  sectionLabel: {
    ...Typography.micro,
    color: Colors.textMuted,
    paddingHorizontal: 4,
    letterSpacing: 0.6,
  },
  menuCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.md,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  menuRowPressed: {
    backgroundColor: Colors.surfaceSubtle,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTextBlock: {
    flex: 1,
    gap: 1,
  },
  menuTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  menuSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  signOutBlock: {
    gap: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  versionText: {
    ...Typography.micro,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalFlex: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTitle: {
    ...Typography.h2,
    color: Colors.textPrimary,
  },
  modalContent: {
    padding: Spacing.base,
    gap: Spacing.base,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  switchTextBlock: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  switchSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  modalActions: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
