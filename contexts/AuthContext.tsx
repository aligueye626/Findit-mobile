import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  authService,
  loadUserProfile,
  type RegisterPayload,
  type RegisterResult,
} from '@/services/authService';
import { isSupabaseConfigured } from '@/services/supabase/client';
import type { UpdateUserProfileInput, UserProfile, UserRole } from '@/types';

export interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  role: UserRole | null;
  isAdmin: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<RegisterResult>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (updates: UpdateUserProfileInput) => Promise<void>;
  refreshSession: () => Promise<void>;
  registerBeforeLogoutHook: (fn: () => Promise<void>) => () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(configured);

  const beforeLogoutHooksRef = useRef<Set<() => Promise<void>>>(new Set());

  const registerBeforeLogoutHook = useCallback((fn: () => Promise<void>) => {
    beforeLogoutHooksRef.current.add(fn);
    return () => {
      beforeLogoutHooksRef.current.delete(fn);
    };
  }, []);

  useEffect(() => {
    if (!configured) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    const restoreInitialSession = async () => {
      try {
        const session = await authService.getInitialSession();
        if (!isMounted) return;

        if (!session?.user) {
          setUser(null);
          return;
        }

        const profile = await loadUserProfile(session.user);
        if (isMounted) {
          setUser(profile);
        }
      } catch (error) {
        console.warn('[FindIt Supabase Auth] Failed to restore session:', error);
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    restoreInitialSession();

    const unsubscribe = authService.subscribeToAuthState(async (_event, session) => {
      if (!isMounted) return;

      if (!session?.user) {
        setUser(null);
        setIsLoading(false);
        return;
      }

      try {
        const profile = await loadUserProfile(session.user);
        if (isMounted) {
          setUser(profile);
        }
      } catch (error) {
        console.warn('[FindIt Supabase Auth] Failed to load profile on auth change:', error);
        if (isMounted) {
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [configured]);

  const login = useCallback(async (email: string, password: string) => {
    const profile = await authService.signIn({ email, password });
    setUser(profile);
  }, []);

  const register = useCallback(async (payload: RegisterPayload): Promise<RegisterResult> => {
    const result = await authService.register(payload);
    if (result.profile) {
      setUser(result.profile);
    }
    return result;
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await authService.sendPasswordReset(email);
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    await authService.updatePassword(newPassword);
  }, []);

  const logout = useCallback(async () => {
    for (const hook of Array.from(beforeLogoutHooksRef.current)) {
      try {
        await hook();
      } catch (err) {
        console.warn('[FindIt Auth] Pre-logout cleanup hook failed:', err);
      }
    }
    await authService.signOut();
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (updates: UpdateUserProfileInput) => {
      if (!user) {
        throw new Error('You must be signed in to update your profile.');
      }
      const updated = await authService.updateUserProfile(user.uid, updates);
      setUser(updated);
    },
    [user],
  );

  const refreshSession = useCallback(async () => {
    if (!configured) return;
    const profile = await authService.refreshCurrentUserProfile();
    setUser(profile);
  }, [configured]);

  const role: UserRole | null = user?.role ?? null;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      role,
      isAdmin: role === 'admin',
      isLoading,
      isConfigured: configured,
      login,
      register,
      sendPasswordReset,
      updatePassword,
      logout,
      updateProfile,
      refreshSession,
      registerBeforeLogoutHook,
    }),
    [
      user,
      role,
      isLoading,
      configured,
      login,
      register,
      sendPasswordReset,
      updatePassword,
      logout,
      updateProfile,
      refreshSession,
      registerBeforeLogoutHook,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
