import { getSupabaseClient } from '@/services/supabase/client';
import { ReportStatus, type Item, type ItemReport } from '@/types';

export const REPORTS_TABLE = 'reports';

interface ReportRow {
  id: string;
  reporter_id: string;
  reporter_name: string;
  item_id: string;
  item_title: string;
  item_owner_id: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolved_by: string | null;
  resolution_note: string | null;
  created_at: string | null;
  updated_at: string | null;
}

const REPORT_SELECT =
  'id, reporter_id, reporter_name, item_id, item_title, item_owner_id, reason, details, status, resolved_by, resolution_note, created_at, updated_at';

function mapReportRow(row: ReportRow): ItemReport {
  return {
    id: row.id,
    reporterId: row.reporter_id,
    reporterName: row.reporter_name,
    itemId: row.item_id,
    itemTitle: row.item_title,
    itemOwnerId: row.item_owner_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    resolvedBy: row.resolved_by,
    resolutionNote: row.resolution_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getReportErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  const code =
    error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
      ? error.code
      : '';
  const lower = message.toLowerCase();

  if (code === '23505' || lower.includes('duplicate key')) {
    return 'You have already reported this listing. An administrator will review it.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'Action blocked by security rules. You cannot report your own listing.';
  }
  return message || 'Unable to process report.';
}

export const reportService = {
  async submitReport(params: {
    item: Item;
    reporterId: string;
    reporterName: string;
    reason: string;
    details?: string;
  }): Promise<ItemReport> {
    const { item, reporterId, reporterName, reason, details } = params;

    if (item.ownerId === reporterId) {
      throw new Error('You cannot report your own listing.');
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      throw new Error('Please select a reason for your report.');
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from(REPORTS_TABLE)
      .insert({
        reporter_id: reporterId,
        reporter_name: reporterName.trim() || 'DAUST Student',
        item_id: item.id,
        item_title: item.title,
        item_owner_id: item.ownerId,
        reason: trimmedReason,
        details: details?.trim() || null,
        status: ReportStatus.PENDING,
        resolved_by: null,
        resolution_note: null,
      })
      .select(REPORT_SELECT)
      .single<ReportRow>();

    if (error) throw error;
    return mapReportRow(data);
  },

  subscribeToAllReports(
    onData: (reports: ItemReport[]) => void,
    onError: (error: Error) => void,
  ): () => void {
    const supabase = getSupabaseClient();
    let active = true;

    const fetchReports = async () => {
      try {
        const { data, error } = await supabase
          .from(REPORTS_TABLE)
          .select(REPORT_SELECT)
          .order('created_at', { ascending: false })
          .returns<ReportRow[]>();

        if (!active) return;
        if (error) {
          onError(new Error(error.message));
          return;
        }
        onData((data ?? []).map(mapReportRow));
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err : new Error('Failed to load reports.'));
        }
      }
    };

    fetchReports();

    const channel = supabase
      .channel(`reports-admin-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: REPORTS_TABLE },
        () => {
          fetchReports();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  },

  async updateReportStatus(params: {
    reportId: string;
    adminUid: string;
    status: ReportStatus.RESOLVED | ReportStatus.DISMISSED;
    resolutionNote?: string;
  }): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from(REPORTS_TABLE)
      .update({
        status: params.status,
        resolved_by: params.adminUid,
        resolution_note: params.resolutionNote?.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.reportId);

    if (error) throw error;
  },
};
