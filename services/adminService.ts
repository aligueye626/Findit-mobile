import { ITEMS_TABLE, itemService } from '@/services/itemService';
import { reportService } from '@/services/reportService';
import { getSupabaseClient } from '@/services/supabase/client';
import { ItemStatus, ReportStatus, type Item } from '@/types';

export interface PlatformStats {
  totalUsers: number;
  totalLostItems: number;
  totalFoundItems: number;
  activeListings: number;
  returnedItems: number;
  pendingReports: number;
}

export const EMPTY_PLATFORM_STATS: PlatformStats = {
  totalUsers: 0,
  totalLostItems: 0,
  totalFoundItems: 0,
  activeListings: 0,
  returnedItems: 0,
  pendingReports: 0,
};

/**
 * Privileged Admin Operations.
 * Every operation is enforced server-side by PostgreSQL RLS & `public.is_admin()`
 * checking signed JWT `app_metadata.role === 'admin'`.
 */
export const adminService = {
  async fetchPlatformStats(): Promise<PlatformStats> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('get_admin_platform_stats');

    if (error) throw error;
    if (!data || typeof data !== 'object') {
      return EMPTY_PLATFORM_STATS;
    }

    const record = data as Partial<PlatformStats>;
    return {
      totalUsers: Number(record.totalUsers ?? 0),
      totalLostItems: Number(record.totalLostItems ?? 0),
      totalFoundItems: Number(record.totalFoundItems ?? 0),
      activeListings: Number(record.activeListings ?? 0),
      returnedItems: Number(record.returnedItems ?? 0),
      pendingReports: Number(record.pendingReports ?? 0),
    };
  },

  async closeListing(itemId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(ITEMS_TABLE)
      .update({ status: ItemStatus.CLOSED })
      .eq('id', itemId);

    if (error) throw error;
  },

  async removeListing(params: {
    item: Item;
    adminUid: string;
    relatedReportId?: string;
  }): Promise<void> {
    await itemService.deleteItem({
      item: params.item,
      requesterId: params.adminUid,
      isAdmin: true,
    });

    if (params.relatedReportId) {
      await reportService.updateReportStatus({
        reportId: params.relatedReportId,
        adminUid: params.adminUid,
        status: ReportStatus.RESOLVED,
        resolutionNote: 'Inappropriate listing removed by administrator.',
      });
    }
  },
};
