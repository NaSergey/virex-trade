import { HISTORY_KEY, isRoundRecord, mergeHistory, parseHistory, type RoundRecord } from './stats';

const BATCH_SIZE = 25;
export type HistorySyncStatus = 'loading' | 'syncing' | 'synced' | 'offline';
export type HistorySnapshot = {
  history: RoundRecord[];
  pending: number;
  status: HistorySyncStatus;
  storageWarning: boolean;
};
export type HistoryApi = {
  load: () => Promise<RoundRecord[]>;
  save: (rounds: RoundRecord[]) => Promise<{ ids: string[] }>;
};
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const combinePending = (...lists: RoundRecord[][]): RoundRecord[] => {
  const unique = new Map<string, RoundRecord>();
  for (const list of lists) for (const row of list) unique.set(row.id, row);
  return [...unique.values()].sort((a, b) => a.date - b.date);
};
function parsePending(raw: string | null): RoundRecord[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data) ? combinePending(data.filter(isRoundRecord)) : [];
  } catch { return []; }
}

/**
 * Server history is authoritative. Pending results are saved before the network
 * request and removed only after the server explicitly acknowledges their IDs.
 * All storage keys after migration are account-specific.
 */
export class PokerHistorySync {
  private history: RoundRecord[] = [];
  private pending: RoundRecord[] = [];
  private acknowledged = new Set<string>();
  private status: HistorySyncStatus = 'loading';
  private storageWarning = false;
  private active = true;
  private started = false;
  private inFlight: Promise<void> | null = null;
  private rerun = false;
  private readonly cacheKey: string;
  private readonly pendingKey: string;

  constructor(userId: string, private readonly storage: StoragePort, private readonly api: HistoryApi,
    private readonly onChange: (snapshot: HistorySnapshot) => void) {
    this.cacheKey = HISTORY_KEY + ':cache:' + userId;
    this.pendingKey = HISTORY_KEY + ':pending:' + userId;
  }

  private read(key: string): string | null {
    try { return this.storage.getItem(key); } catch { return null; }
  }

  private reloadPending() {
    this.pending = combinePending(parsePending(this.read(this.pendingKey)), this.pending).filter(row => !this.acknowledged.has(row.id));
  }

  private persistPending(): boolean {
    try {
      if (this.pending.length) this.storage.setItem(this.pendingKey, JSON.stringify(this.pending));
      else this.storage.removeItem(this.pendingKey);
      this.storageWarning = false;
      return true;
    } catch {
      this.storageWarning = this.pending.length > 0;
      return false;
    }
  }

  private persistCache() {
    try { this.storage.setItem(this.cacheKey, JSON.stringify(this.history)); } catch {}
  }

  private publish(status = this.status) {
    this.status = status;
    if (this.active) this.onChange({ history: this.history, pending: this.pending.length, status, storageWarning: this.storageWarning });
  }

  start(): Promise<void> {
    if (this.started) return this.sync();
    this.started = true;
    this.reloadPending();
    const legacyRaw = this.read(HISTORY_KEY);
    const legacy = parseHistory(legacyRaw);
    this.pending = combinePending(this.pending, legacy);
    this.history = mergeHistory(parseHistory(this.read(this.cacheKey)), this.pending);
    // Move existing browser history into the durable account outbox first.
    // A crash between these steps only causes a harmless duplicate upload.
    if (this.persistPending() && legacyRaw !== null && legacy.length) {
      try { this.storage.removeItem(HISTORY_KEY); } catch {}
    }
    this.publish();
    return this.sync();
  }

  add(record: RoundRecord): void {
    if (!this.active) return;
    this.reloadPending();
    if (this.history.some(row => row.id === record.id) || this.pending.some(row => row.id === record.id)) return;
    this.pending = combinePending(this.pending, [record]);
    this.history = mergeHistory(this.history, this.pending);
    this.persistPending();
    this.publish();
    void this.sync();
  }

  sync(): Promise<void> {
    if (!this.active) return Promise.resolve();
    if (this.inFlight) { this.rerun = true; return this.inFlight; }
    const run = this.run();
    this.inFlight = run;
    void run.finally(() => { this.inFlight = null; });
    return run;
  }

  private async run(): Promise<void> {
    try {
      do {
        this.rerun = false;
        this.reloadPending();
        this.history = mergeHistory(this.history, this.pending);
        this.publish('syncing');
        while (this.active && this.pending.length) {
          const batch = this.pending.slice(0, BATCH_SIZE);
          const response = await this.api.save(batch);
          if (!this.active) return;
          const acknowledged = new Set(response.ids);
          if (batch.some(row => !acknowledged.has(row.id))) throw new Error('Missing poker history acknowledgement');
          // Include rounds added in this tab or another tab while the request was in flight.
          this.reloadPending();
          for (const id of acknowledged) this.acknowledged.add(id);
          this.pending = this.pending.filter(row => !acknowledged.has(row.id));
          // In-memory acknowledgements prevent re-reading stale local outbox rows
          // if storage becomes unwritable during an otherwise successful sync.
          this.persistPending();
          this.publish();
        }
        const server = await this.api.load();
        if (!this.active) return;
        // Keep unacknowledged results visible, but prefer the database for duplicates.
        this.history = mergeHistory(this.pending, server);
        this.persistCache();
        this.publish(this.pending.length ? 'offline' : 'synced');
      } while (this.rerun && this.active);
    } catch {
      this.publish('offline');
    }
  }

  dispose() { this.active = false; }
}
