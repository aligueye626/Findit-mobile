import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { isSupabaseConfigured } from '@/services/supabase/client';
import {
  getNotificationErrorMessage,
  notificationService,
} from '@/services/notificationService';
import {
  configureForegroundNotificationHandler,
  openNotificationSettings,
  refreshExpoPushToken,
  registerDeviceForRemotePush,
  removePushTokenFromDatabase,
  type PushRegistrationStatus,
  type RegisteredPushToken,
} from '@/services/pushTokenService';
import type { AppNotification } from '@/types';

configureForegroundNotificationHandler();

export interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  pushStatus: PushRegistrationStatus;
  pushStatusMessage: string | null;
  canAskPushPermissionAgain: boolean;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refresh: () => void;
  requestPushRegistration: () => Promise<void>;
  openPushSettings: () => Promise<void>;
  cleanupDeviceToken: () => Promise<void>;
}

export const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined,
);

interface NotificationProviderProps {
  children: React.ReactNode;
}

function navigateFromNotificationData(data: Record<string, unknown> | undefined): void {
  if (!data) return;

  const notificationId =
    typeof data.notificationId === 'string' && data.notificationId
      ? data.notificationId
      : null;

  if (notificationId) {
    notificationService.markAsRead(notificationId).catch(() => {
      // Non-fatal background read sync
    });
  }

  const conversationId =
    typeof data.relatedConversationId === 'string' && data.relatedConversationId
      ? data.relatedConversationId
      : null;
  const claimId =
    typeof data.relatedClaimId === 'string' && data.relatedClaimId
      ? data.relatedClaimId
      : null;
  const itemId =
    typeof data.relatedItemId === 'string' && data.relatedItemId
      ? data.relatedItemId
      : null;

  if (conversationId) {
    router.push({ pathname: '/chat/[id]', params: { id: conversationId } });
  } else if (claimId) {
    router.push('/claims');
  } else if (itemId) {
    router.push({ pathname: '/item/[id]', params: { id: itemId } });
  } else {
    router.push('/notifications');
  }
}

export function NotificationProvider({ children }: NotificationProviderProps) {
  const { user, isAuthenticated, registerBeforeLogoutHook } = useAuth();
  const configured = isSupabaseConfigured();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(configured && user?.uid));
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [pushStatus, setPushStatus] = useState<PushRegistrationStatus>('idle');
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(null);
  const [canAskPushPermissionAgain, setCanAskPushPermissionAgain] = useState<boolean>(true);

  const activeTokenRef = useRef<RegisteredPushToken | null>(null);
  const activeUserIdRef = useRef<string | null>(null);
  const handledResponseIdsRef = useRef<Set<string>>(new Set());

  // 1. Real-time Supabase Notification Center subscription
  useEffect(() => {
    if (!configured || !user?.uid) {
      setNotifications([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    setError(null);
    setIsLoading(true);

    const unsubscribe = notificationService.subscribeToUserNotifications(
      user.uid,
      (list) => {
        setNotifications(list);
        setIsLoading(false);
      },
      (err) => {
        setError(getNotificationErrorMessage(err));
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, [configured, user?.uid, reloadKey]);

  // 2. Remote Push Registration + Expo Push Token Refresh Handling
  const runRegistration = useCallback(async (uid: string) => {
    const result = await registerDeviceForRemotePush(uid);
    setPushStatus(result.status);
    setPushStatusMessage(result.message ?? null);
    if (typeof result.canAskAgain === 'boolean') {
      setCanAskPushPermissionAgain(result.canAskAgain);
    }
    if (result.registeredToken) {
      activeTokenRef.current = result.registeredToken;
      activeUserIdRef.current = uid;
    }
  }, []);

  useEffect(() => {
    if (!configured || !isAuthenticated || !user?.uid) {
      activeTokenRef.current = null;
      activeUserIdRef.current = null;
      setPushStatus('idle');
      setPushStatusMessage(null);
      setCanAskPushPermissionAgain(true);
      return;
    }

    activeUserIdRef.current = user.uid;
    runRegistration(user.uid);

    // When the OS rotates the underlying FCM/APNs token, request a fresh Expo Push Token
    const tokenRefreshSub = Notifications.addPushTokenListener(async () => {
      const uid = activeUserIdRef.current;
      if (!uid) return;

      try {
        const refreshed = await refreshExpoPushToken(uid, activeTokenRef.current?.token);
        if (refreshed) {
          activeTokenRef.current = refreshed;
          setPushStatus('registered');
          setPushStatusMessage(null);
        }
      } catch (err) {
        console.warn('[FindIt Push] Token refresh update failed:', err);
      }
    });

    return () => {
      tokenRefreshSub.remove();
    };
  }, [configured, isAuthenticated, user?.uid, runRegistration]);

  // Re-check permissions automatically if the user returns from OS Settings
  useEffect(() => {
    if (!configured || !isAuthenticated || !user?.uid || pushStatus !== 'denied') {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && activeUserIdRef.current) {
        runRegistration(activeUserIdRef.current);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [configured, isAuthenticated, user?.uid, pushStatus, runRegistration]);

  // 3. Register pre-logout cleanup so device token is removed BEFORE signOut()
  const cleanupDeviceToken = useCallback(async () => {
    const uid = activeUserIdRef.current;
    const tokenDoc = activeTokenRef.current;
    if (uid && tokenDoc) {
      await removePushTokenFromDatabase(uid, tokenDoc.token);
      activeTokenRef.current = null;
    }
  }, []);

  useEffect(() => {
    return registerBeforeLogoutHook(cleanupDeviceToken);
  }, [registerBeforeLogoutHook, cleanupDeviceToken]);

  // 4. Foreground notification listener & Background/Cold-Start tap navigation
  useEffect(() => {
    if (!isAuthenticated) return;

    const handleNotificationResponse = (response: Notifications.NotificationResponse) => {
      const responseId = response.notification.request.identifier;
      if (handledResponseIdsRef.current.has(responseId)) return;
      handledResponseIdsRef.current.add(responseId);

      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      navigateFromNotificationData(data);
    };

    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      // Foreground presentation is handled by setNotificationHandler;
      // Notification Center updates automatically via Supabase Realtime.
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse,
    );

    // Handle notification tap that launched the app from a killed/background state
    Notifications.getLastNotificationResponseAsync()
      .then((lastResponse) => {
        if (lastResponse) {
          handleNotificationResponse(lastResponse);
        }
      })
      .catch(() => {
        // Ignore on unsupported runtimes
      });

    return () => {
      receivedSub.remove();
      responseSub.remove();
    };
  }, [isAuthenticated]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications],
  );

  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      await notificationService.markAsRead(notificationId);
    } catch {
      // Non-fatal UI error
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    try {
      await notificationService.markAllAsRead(unreadIds);
    } catch {
      // Non-fatal UI error
    }
  }, [notifications]);

  const refresh = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  const requestPushRegistration = useCallback(async () => {
    if (!user?.uid) return;
    if (pushStatus === 'denied' && !canAskPushPermissionAgain) {
      await openNotificationSettings();
      return;
    }
    await runRegistration(user.uid);
  }, [user?.uid, pushStatus, canAskPushPermissionAgain, runRegistration]);

  const openPushSettings = useCallback(async () => {
    await openNotificationSettings();
  }, []);

  const value = useMemo<NotificationContextValue>(
    () => ({
      notifications,
      unreadCount,
      isLoading,
      error,
      pushStatus,
      pushStatusMessage,
      canAskPushPermissionAgain,
      markAsRead,
      markAllAsRead,
      refresh,
      requestPushRegistration,
      openPushSettings,
      cleanupDeviceToken,
    }),
    [
      notifications,
      unreadCount,
      isLoading,
      error,
      pushStatus,
      pushStatusMessage,
      canAskPushPermissionAgain,
      markAsRead,
      markAllAsRead,
      refresh,
      requestPushRegistration,
      openPushSettings,
      cleanupDeviceToken,
    ],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}
