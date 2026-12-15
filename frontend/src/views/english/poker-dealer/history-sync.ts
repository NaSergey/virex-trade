import { HISTORY_KEY, isRoundRecord, mergeHistory, parseHistory, type RoundRecord } from './stats';

const BATCH_SIZE = 25;
export type HistorySyncStatus = 'loading' | 'syncing' | 'synced' | 'offline';
type HistoryRow = { id: string; date: number };
export type HistorySnapshot<T extends HistoryRow = RoundRecord> = {
  history: T[];
  pending: number;
  status: HistorySyncStatus;
  storageWarning: boolean;
};
export type HistoryApi<T extends HistoryRow = RoundRecord> = {
  load: () => Promise<T[]>;
  save: (rounds: T[]) => Promise<{ ids: string[] }>;
};
type StoragePort = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type HistoryConfig<T extends HistoryRow> = {
  key: string;
  legacyKey?: string;
  validate: (value: unknown) => value is T;
  parse: (raw: string | null) => T[];
  merge: (...lists: T[][]) => T[];
};
const DEFAULT_CONFIG: HistoryConfig<RoundRecord> = {
  key: HISTORY_KEY, legacyKey: HISTORY_KEY, validate: isRoundRecord, parse: parseHistory, merge: mergeHistory,
};

const combinePending = <T extends HistoryRow>(...lists: T[][]): T[] => {
  const unique = new Map<string, T>();
  for (const list of lists) for (const row of list) unique.set(row.id, row);
  return [...unique.values()].sort((a, b) => a.date - b.date);
};
function parsePending<T extends HistoryRow>(raw: string | null, validate: (value: unknown) => value is T): T[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data) ? combinePending(data.filter(validate)) : [];
  } catch { return []; }
}

/**
 * Server history is authoritative. Pending results are saved before the network
 * request and removed only after the server explicitly acknowledges their IDs.
 * All storage keys after migration are account-specific.
 */
export class PokerHistorySync<T extends HistoryRow = RoundRecord> {
  private history: T[] = [];
  private pending: T[] = [];
  private acknowledged = new Set<string>();
  private status: HistorySyncStatus = 'loading';
  private storageWarning = false;
  private active = true;
  private started = false;
  private inFlight: Promise<void> | null = null;
  private rerun = false;
  private readonly cacheKey: string;
  private readonly pendingKey: string;

  private readonly config: HistoryConfig<T>;
  constructor(userId: string, private readonly storage: StoragePort, private readonly api: HistoryApi<T>,
    private readonly onChange: (snapshot: HistorySnapshot<T>) => void, config?: HistoryConfig<T>) {
    // Default preserves the original Hold'em storage format and migration.
    this.config = config ?? DEFAULT_CONFIG as unknown as HistoryConfig<T>;
    this.cacheKey = this.config.key + ':cache:' + userId;
    this.pendingKey = this.config.key + ':pending:' + userId;
  }

  private read(key: string): string | null {
    try { return this.storage.getItem(key); } catch { return null; }
  }

  private reloadPending() {
    this.pending = combinePending(parsePending(this.read(this.pendingKey), this.config.validate), this.pending).filter(row => !this.acknowledged.has(row.id));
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
    const legacyKey = this.config.legacyKey;
    const legacyRaw = legacyKey ? this.read(legacyKey) : null;
    const legacy = this.config.parse(legacyRaw);
    this.pending = combinePending(this.pending, legacy);
    this.history = this.config.merge(this.config.parse(this.read(this.cacheKey)), this.pending);
    // Move existing browser history into the durable account outbox first.
    // A crash between these steps only causes a harmless duplicate upload.
    if (this.persistPending() && legacyKey && legacyRaw !== null && legacy.length) {
      try { this.storage.removeItem(legacyKey); } catch {}
    }
    this.publish();
    return this.sync();
  }

  add(record: T): void {
    if (!this.active) return;
    this.reloadPending();
    if (this.history.some(row => row.id === record.id) || this.pending.some(row => row.id === record.id)) return;
    this.pending = combinePending(this.pending, [record]);
    this.history = this.config.merge(this.history, this.pending);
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
        this.history = this.config.merge(this.history, this.pending);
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
        this.history = this.config.merge(this.pending, server);
        this.persistCache();
        this.publish(this.pending.length ? 'offline' : 'synced');
      } while (this.rerun && this.active);
    } catch {
      this.publish('offline');
    }
  }

  dispose() { this.active = false; }
}
