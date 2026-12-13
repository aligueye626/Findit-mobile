export enum ReportStatus {
  PENDING = 'PENDING',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

export const REPORT_REASONS = [
  'Spam or Duplicate Listing',
  'Inappropriate or Offensive Content',
  'Fake or Misleading Information',
  'Exposes Private Phone or Personal Info',
  'Other Violation',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export interface ItemReport {
  id: string;
  reporterId: string;
  reporterName: string;
  itemId: string;
  itemTitle: string;
  itemOwnerId: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolvedBy: string | null;
  resolutionNote: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}
