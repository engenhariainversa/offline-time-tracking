// Uploads the SQLite queue in idempotent batches (spec §7.6): network error → stop the pass and retry
// later with backoff; definitive refusal → the batch fails and never blocks the rest; single-flight flush.
// A device reset or revocation never deletes entries.
import { SYNC_BATCH_MAX_ENTRIES } from '@repo/api-contract';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ApiClient } from '@/services/api/client';
import { ApiError, errorMessage } from '@/services/api/errors';
import { deviceRevoked } from '@/services/signal';
import type {
  LocalBatch,
  LocalEntry,
  QueueCounts,
  TimeEntriesRepository,
} from '@/features/time-entries/model/time-entries-repository';
import { backoffDelay } from '../model/backoff';

/** Automatic syncs leave the newest entries alone this long (undo window); "Sync now" sends everything. */
export const UNDO_WINDOW_MS = 10_000;
export const PERIODIC_MS = 60_000;
export const RETENTION_MS = 30 * 24 * 60 * 60_000;

export interface SyncState {
  counts: QueueCounts;
  syncing: boolean;
  lastError: string | null;
  lastSyncAtMs: number | null;
  nextAttemptAtMs: number | null;
  networkOk: boolean;
  unsynced: LocalEntry[];
  batches: LocalBatch[];
  batchDetail: { batch: LocalBatch; entries: LocalEntry[] } | null;
  refresh(): Promise<void>;
  /** `force` skips the backoff wait and the undo window ("Sync now", foreground); timers call it without. */
  flush(opts?: { force?: boolean }): Promise<void>;
  schedule(delayMs: number): void;
  loadUnsynced(): Promise<void>;
  loadBatches(): Promise<void>;
  loadBatch(id: string): Promise<void>;
  retry(ids: string[]): Promise<void>;
  discard(ids: string[]): Promise<void>;
}

export interface SyncDeps {
  repo: TimeEntriesRepository;
  api: Pick<ApiClient, 'syncBatch'>;
  getDeviceToken: () => Promise<string | null>;
  now: () => number;
  uuid: () => string;
  timers: { set(fn: () => void, ms: number): unknown; clear(handle: unknown): void };
  onSynced?: () => void;
}

const isNetwork = (err: unknown) => err instanceof ApiError && err.status === 0;
const isRetryable = (err: unknown) =>
  !(err instanceof ApiError) || err.status === 0 || err.status >= 500 || err.status === 429 || err.status === 401;

export function createSyncStore(deps: SyncDeps): StoreApi<SyncState> {
  let inFlight: Promise<void> | null = null;
  let rerun = false;
  let forceNext = false;
  let timer: { handle: unknown; at: number } | null = null;

  const store = createStore<SyncState>()((set, get) => ({
    counts: { pending: 0, inBatch: 0, rejected: 0 },
    syncing: false,
    lastError: null,
    lastSyncAtMs: null,
    nextAttemptAtMs: null,
    networkOk: true,
    unsynced: [],
    batches: [],
    batchDetail: null,

    async refresh() {
      set({ counts: await deps.repo.counts() });
    },

    flush(opts) {
      if (opts?.force) forceNext = true;
      if (inFlight) {
        rerun = true;
        return inFlight;
      }
      inFlight = (async () => {
        do {
          rerun = false;
          const force = forceNext;
          forceNext = false;
          await run(force);
        } while (rerun);
      })().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },

    schedule(delayMs) {
      const at = deps.now() + delayMs;
      if (timer && timer.at <= at) return;
      if (timer) deps.timers.clear(timer.handle);
      timer = {
        at,
        handle: deps.timers.set(() => {
          timer = null;
          void get().flush();
        }, delayMs),
      };
    },

    async loadUnsynced() {
      set({ unsynced: await deps.repo.listUnsynced() });
    },
    async loadBatches() {
      set({ batches: await deps.repo.listBatches() });
    },
    async loadBatch(id) {
      set({ batchDetail: await deps.repo.getBatch(id) });
    },
    async retry(ids) {
      await deps.repo.retryRejected(ids);
      await get().refresh();
      await get().loadUnsynced();
      void get().flush({ force: true });
    },
    async discard(ids) {
      await deps.repo.discardRejected(ids);
      await get().refresh();
      await get().loadUnsynced();
    },
  }));

  async function run(force: boolean) {
    const token = await deps.getDeviceToken();
    if (!token) return;
    store.setState({ syncing: true });
    const sendAll = force;
    try {
      for (;;) {
        const now = deps.now();
        let batch: LocalBatch | null = await deps.repo.openBatch();
        if (!force && batch?.nextAttemptAtMs && batch.nextAttemptAtMs > now) {
          store.getState().schedule(batch.nextAttemptAtMs - now); // still in backoff: wait for the timer
          break;
        }
        force = false; // only the first attempt of a pass skips the wait
        batch ??= await deps.repo.buildBatch(
          deps.uuid(),
          now,
          sendAll ? now : now - UNDO_WINDOW_MS,
          SYNC_BATCH_MAX_ENTRIES,
        );
        if (!batch) {
          const { pending } = await deps.repo.counts();
          if (pending) store.getState().schedule(UNDO_WINDOW_MS); // entries still inside the undo window
          break;
        }
        const entries = await deps.repo.entriesOf(batch.id);
        const counts = await deps.repo.counts();
        try {
          const res = await deps.api.syncBatch(token, {
            id: batch.id,
            sentAt: new Date(deps.now()).toISOString(),
            queueSize: Math.max(0, counts.pending + counts.inBatch - entries.length),
            entries: entries.map(toUpload),
          });
          await deps.repo.applyResult(batch.id, res, deps.now());
          store.setState({ lastSyncAtMs: deps.now(), lastError: null, networkOk: true, nextAttemptAtMs: null });
          deps.onSynced?.();
        } catch (err) {
          if (err instanceof ApiError && err.code === 'DEVICE_REVOKED') {
            // The entries stay in the queue; they upload after the phone is registered again.
            await deps.repo.recordAttempt(batch.id, deps.now(), errorMessage(err), deps.now() + backoffDelay(1));
            store.setState({ lastError: errorMessage(err) });
            deviceRevoked.emit();
            break;
          }
          if (isRetryable(err)) {
            const delay = backoffDelay(batch.attempts + 1);
            await deps.repo.recordAttempt(batch.id, deps.now(), errorMessage(err), deps.now() + delay);
            store.setState({
              lastError: errorMessage(err),
              networkOk: !isNetwork(err),
              nextAttemptAtMs: deps.now() + delay,
            });
            store.getState().schedule(delay);
            break;
          }
          await deps.repo.failBatch(batch.id, errorMessage(err), deps.now()); // 400/413: needs an app update
          store.setState({ lastError: errorMessage(err), networkOk: true });
        }
      }
      await deps.repo.prune(deps.now() - RETENTION_MS);
    } finally {
      store.setState({ syncing: false, counts: await deps.repo.counts() });
      if (store.getState().unsynced.length) await store.getState().loadUnsynced();
      if (store.getState().batches.length || store.getState().lastSyncAtMs) await store.getState().loadBatches();
    }
  }

  return store;
}

function toUpload(e: LocalEntry) {
  return {
    id: e.id,
    employeeId: e.employeeId,
    employeeCode: e.employeeCode,
    supportPointId: e.supportPointId,
    recordedDeviceId: e.deviceId,
    recordedAt: e.recordedAt,
    tzOffsetMinutes: e.tzOffsetMinutes,
    sequence: e.seq,
  };
}
