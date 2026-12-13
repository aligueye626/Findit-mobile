import type { AuthChangeEvent, Session, User as SupabaseUser } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/services/supabase/client';
import type { UpdateUserProfileInput, UserProfile, UserRole } from '@/types';

export const PROFILES_TABLE = 'profiles';

export interface SignInCredentials {
  email: string;
  password: string;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  department?: string;
  phoneNumber?: string;
}

export interface RegisterResult {
  profile: UserProfile | null;
  emailConfirmationRequired: boolean;
}

interface ProfileRow {
  uid: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  profile_image: string | null;
  role: UserRole;
  department: string | null;
  student_id: string | null;
  allow_phone_share_requests: boolean;
  created_at: string | null;
  updated_at: string | null;
}

/**
 * Translates Supabase Auth and PostgREST errors into clear user-facing messages.
 */
export function getAuthErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  const lower = message.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address using the link sent to your inbox before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Password is too weak. Use at least 6 characters with letters and numbers.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Please enter a valid university email address.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('network request failed') || lower.includes('failed to fetch')) {
    return 'Network error. Please check your internet connection and try again.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'You do not have permission to access or modify this profile data.';
  }

  return message || 'Something went wrong. Please try again.';
}

/**
 * Resolves the user's authoritative role from server-controlled `app_metadata` ONLY.
 * NEVER reads `user_metadata` (which is user-editable).
 */
export function resolveVerifiedUserRole(supabaseUser: SupabaseUser): UserRole {
  return supabaseUser.app_metadata?.role === 'admin' ? 'admin' : 'student';
}

function mapProfileRow(row: ProfileRow, verifiedRole: UserRole): UserProfile {
  return {
    uid: row.uid,
    fullName: row.full_name,
    email: row.email,
    phoneNumber: row.phone_number,
    profileImage: row.profile_image,
    role: verifiedRole,
    department: row.department,
    studentId: row.student_id,
    allowPhoneShareRequests: Boolean(row.allow_phone_share_requests),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Loads the authenticated user's row from `public.profiles`.
 * If the user was created manually in the Supabase Dashboard before the trigger
 * ran, bootstraps their baseline profile row safely with their verified role.
 */
export async function loadUserProfile(supabaseUser: SupabaseUser): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const verifiedRole = resolveVerifiedUserRole(supabaseUser);

  const { data, error } = await supabase
    .from(PROFILES_TABLE)
    .select(
      'uid, full_name, email, phone_number, profile_image, role, department, student_id, allow_phone_share_requests, created_at, updated_at',
    )
    .eq('uid', supabaseUser.id)
    .maybeSingle<ProfileRow>();

  if (error) {
    throw error;
  }

  if (data) {
    return mapProfileRow(data, verifiedRole);
  }

  // Fallback profile bootstrap (e.g. account created directly in Dashboard before migration)
  const fallbackEmail = (supabaseUser.email ?? '').toLowerCase();
  const metaFullName =
    typeof supabaseUser.user_metadata?.full_name === 'string'
      ? supabaseUser.user_metadata.full_name.trim()
      : '';
  const fallbackName =
    metaFullName.length >= 2
      ? metaFullName
      : fallbackEmail.split('@')[0]?.length >= 2
        ? fallbackEmail.split('@')[0]
        : 'DAUST Member';

  const metaDept =
    typeof supabaseUser.user_metadata?.department === 'string'
      ? supabaseUser.user_metadata.department.trim() || null
      : null;
  const metaPhone =
    typeof supabaseUser.user_metadata?.phone_number === 'string'
      ? supabaseUser.user_metadata.phone_number.trim() || null
      : null;

  const { data: inserted, error: insertError } = await supabase
    .from(PROFILES_TABLE)
    .insert({
      uid: supabaseUser.id,
      full_name: fallbackName,
      email: fallbackEmail,
      phone_number: metaPhone,
      profile_image: null,
      role: verifiedRole,
      department: metaDept,
      allow_phone_share_requests: Boolean(metaPhone),
    })
    .select(
      'uid, full_name, email, phone_number, profile_image, role, department, student_id, allow_phone_share_requests, created_at, updated_at',
    )
    .single<ProfileRow>();

  if (insertError) {
    throw insertError;
  }

  return mapProfileRow(inserted, verifiedRole);
}

export const authService = {
  async signIn(credentials: SignInCredentials): Promise<UserProfile> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email.trim().toLowerCase(),
      password: credentials.password,
    });

    if (error) {
      throw error;
    }

    if (!data.user) {
      throw new Error('Authentication succeeded without a user session.');
    }

    return loadUserProfile(data.user);
  },

  async register(payload: RegisterPayload): Promise<RegisterResult> {
    const supabase = getSupabaseClient();
    const normalizedEmail = payload.email.trim().toLowerCase();
    const trimmedName = payload.fullName.trim();
    const trimmedDepartment = payload.department?.trim() || null;
    const trimmedPhone = payload.phoneNumber?.trim() || null;

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password: payload.password,
      options: {
        data: {
          full_name: trimmedName,
          department: trimmedDepartment,
          phone_number: trimmedPhone,
        },
      },
    });

    if (error) {
      throw error;
    }

    if (!data.user) {
      throw new Error('Could not create user account. Please try again.');
    }

    // If Supabase Auth email confirmation is enabled, session is null until verified
    if (!data.session) {
      return {
        profile: null,
        emailConfirmationRequired: true,
      };
    }

    const profile = await loadUserProfile(data.user);
    return {
      profile,
      emailConfirmationRequired: false,
    };
  },

  async sendPasswordReset(email: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      {
        redirectTo: 'findit://reset-password',
      },
    );

    if (error) {
      throw error;
    }
  },

  async updatePassword(newPassword: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      throw error;
    }
  },

  async signOut(): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }
  },

  async updateUserProfile(
    uid: string,
    updates: UpdateUserProfileInput,
  ): Promise<UserProfile> {
    const supabase = getSupabaseClient();
    const {
      data: { user: currentUser },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !currentUser || currentUser.id !== uid) {
      throw new Error('You must be signed in to update your profile.');
    }

    // Only permitted mutable columns are sent; `role`, `uid`, `email`, and `created_at` are locked by trigger & RLS.
    const allowedPayload: Record<string, unknown> = {};

    if (updates.fullName !== undefined) {
      const nextName = updates.fullName.trim();
      if (nextName.length < 2) {
        throw new Error('Full name must be at least 2 characters.');
      }
      allowedPayload.full_name = nextName;
    }

    if (updates.phoneNumber !== undefined) {
      allowedPayload.phone_number = updates.phoneNumber?.trim() || null;
    }

    if (updates.profileImage !== undefined) {
      allowedPayload.profile_image = updates.profileImage;
    }

    if (updates.department !== undefined) {
      allowedPayload.department = updates.department?.trim() || null;
    }

    if (updates.allowPhoneShareRequests !== undefined) {
      allowedPayload.allow_phone_share_requests = updates.allowPhoneShareRequests;
    }

    const { data, error } = await supabase
      .from(PROFILES_TABLE)
      .update(allowedPayload)
      .eq('uid', uid)
      .select(
        'uid, full_name, email, phone_number, profile_image, role, department, student_id, allow_phone_share_requests, created_at, updated_at',
      )
      .single<ProfileRow>();

    if (error) {
      throw error;
    }

    return mapProfileRow(data, resolveVerifiedUserRole(currentUser));
  },

  async getInitialSession(): Promise<Session | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      throw error;
    }
    return data.session;
  },

  /**
   * Forces a JWT refresh so updated server-side `app_metadata.role` claims take effect immediately.
   */
  async refreshCurrentUserProfile(): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data.session?.user) {
      return null;
    }
    return loadUserProfile(data.session.user);
  },

  subscribeToAuthState(
    listener: (event: AuthChangeEvent, session: Session | null) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(listener);

    return () => {
      subscription.unsubscribe();
    };
  },
};
