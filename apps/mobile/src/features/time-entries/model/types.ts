export type EntryStatus = 'pending' | 'in_batch' | 'synced' | 'rejected';
export type BatchStatus = 'sending' | 'done' | 'failed';
export interface NewEntry {
  id: string;
  employeeId: string;
  employeeCode: number;
  employeeName: string;
  supportPointId: string;
  deviceId: string;
  recordedAt: string;
  recordedAtMs: number;
  tzOffsetMinutes: number;
}
export interface LocalEntry extends NewEntry {
  seq: number;
  status: EntryStatus;
  batchId: string | null;
  result: 'accepted' | 'duplicate' | 'rejected' | null;
  rejectReason: string | null;
  syncedAtMs: number | null;
}
export interface LocalBatch {
  id: string;
  status: BatchStatus;
  entryCount: number;
  createdAtMs: number;
  attempts: number;
  lastAttemptAtMs: number | null;
  nextAttemptAtMs: number | null;
  lastError: string | null;
  ackedAtMs: number | null;
  serverReceivedAt: string | null;
  clockSkewMs: number | null;
  acceptedCount: number | null;
  duplicateCount: number | null;
  rejectedCount: number | null;
}
export interface QueueCounts {
  pending: number;
  inBatch: number;
  rejected: number;
}
