export type UserRole = 'student' | 'admin';

/**
 * Supabase `public.profiles` row shape.
 *
 * PRIVACY & SECURITY RULES:
 * - `phoneNumber` is private to the user (and verified admins) and must NEVER
 *   be copied into publicly readable `items` records.
 * - `role` defaults to `'student'` on registration and cannot be escalated by
 *   the client. Admin privileges are verified via JWT `app_metadata.role`.
 */
export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  profileImage: string | null;
  role: UserRole;
  department?: string | null;
  studentId?: string | null;
  allowPhoneShareRequests: boolean;
  expoPushTokens?: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface UpdateUserProfileInput {
  fullName?: string;
  phoneNumber?: string | null;
  profileImage?: string | null;
  department?: string | null;
  allowPhoneShareRequests?: boolean;
}
