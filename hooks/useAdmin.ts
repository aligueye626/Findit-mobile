import { useCallback, useEffect, useState } from 'react';
import {
  adminService,
  EMPTY_PLATFORM_STATS,
  type PlatformStats,
} from '@/services/adminService';
import { isSupabaseConfigured } from '@/services/supabase/client';
import { getItemErrorMessage, itemService } from '@/services/itemService';
import { getReportErrorMessage, reportService } from '@/services/reportService';
import { ReportStatus, type Item, type ItemReport } from '@/types';

/**
 * Protected hook for the DAUST Admin Dashboard.
 * Does not execute any privileged Supabase reads unless `isAdmin === true`.
 */
export function useAdmin(adminUid: string | undefined, isAdmin: boolean) {
  const configured = isSupabaseConfigured();
  const [stats, setStats] = useState<PlatformStats>(EMPTY_PLATFORM_STATS);
  const [items, setItems] = useState<Item[]>([]);
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(configured && isAdmin));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const loadStats = useCallback(async () => {
    if (!configured || !isAdmin) return;
    try {
      const nextStats = await adminService.fetchPlatformStats();
      setStats(nextStats);
    } catch (err) {
      setError(getItemErrorMessage(err));
    }
  }, [configured, isAdmin]);

  useEffect(() => {
    if (!configured || !isAdmin || !adminUid) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    setError(null);
    setIsLoading(true);
    loadStats();

    let itemsReady = false;
    let reportsReady = false;
    const maybeStopLoading = () => {
      if (itemsReady && reportsReady) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    };

    const unsubItems = itemService.subscribeToRecentItems(
      100,
      (list) => {
        setItems(list);
        itemsReady = true;
        maybeStopLoading();
      },
      (err) => {
        setError(getItemErrorMessage(err));
        itemsReady = true;
        maybeStopLoading();
      },
      { includeReturned: true },
    );

    const unsubReports = reportService.subscribeToAllReports(
      (list) => {
        setReports(list);
        reportsReady = true;
        maybeStopLoading();
      },
      (err) => {
        setError(getReportErrorMessage(err));
        reportsReady = true;
        maybeStopLoading();
      },
    );

    return () => {
      unsubItems();
      unsubReports();
    };
  }, [configured, isAdmin, adminUid, reloadKey, loadStats]);

  const refresh = useCallback(() => {
    if (!isAdmin) return;
    setIsRefreshing(true);
    setReloadKey((k) => k + 1);
  }, [isAdmin]);

  const resolveReport = useCallback(
    async (reportId: string, resolutionNote?: string) => {
      if (!adminUid || !isAdmin) return;
      setBusyId(reportId);
      try {
        await reportService.updateReportStatus({
          reportId,
          adminUid,
          status: ReportStatus.RESOLVED,
          resolutionNote: resolutionNote ?? 'Reviewed and resolved by administrator.',
        });
        await loadStats();
      } finally {
        setBusyId(null);
      }
    },
    [adminUid, isAdmin, loadStats],
  );

  const dismissReport = useCallback(
    async (reportId: string) => {
      if (!adminUid || !isAdmin) return;
      setBusyId(reportId);
      try {
        await reportService.updateReportStatus({
          reportId,
          adminUid,
          status: ReportStatus.DISMISSED,
          resolutionNote: 'Dismissed after administrator review.',
        });
        await loadStats();
      } finally {
        setBusyId(null);
      }
    },
    [adminUid, isAdmin, loadStats],
  );

  const removeListing = useCallback(
    async (item: Item, relatedReportId?: string) => {
      if (!adminUid || !isAdmin) return;
      setBusyId(relatedReportId ?? item.id);
      try {
        await adminService.removeListing({
          item,
          adminUid,
          relatedReportId,
        });
        await loadStats();
      } finally {
        setBusyId(null);
      }
    },
    [adminUid, isAdmin, loadStats],
  );

  const closeListing = useCallback(
    async (itemId: string) => {
      if (!adminUid || !isAdmin) return;
      setBusyId(itemId);
      try {
        await adminService.closeListing(itemId);
        await loadStats();
      } finally {
        setBusyId(null);
      }
    },
    [adminUid, isAdmin, loadStats],
  );

  return {
    stats,
    items,
    reports,
    isLoading,
    isRefreshing,
    error,
    busyId,
    refresh,
    resolveReport,
    dismissReport,
    removeListing,
    closeListing,
  };
}
