import { HISTORY_KEY, isRoundRecord, mergeHistory, parseHistory, type RoundRecord } from './stats';

const BATCH_SIZE = 25;
export type HistorySyncStatus = 'loading' | 'syncing' | 'synced' | 'offline';
type HistoryRow = { id: string; date: number };
export type HistorySnapshot<T extends HistoryRow = RoundRecord> = {
  history: T[];
  pending: number;
  status: HistorySyncStatus;
  storageWarning: boolean;
  error?: string;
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
  isolateRejected?: (error: unknown) => boolean;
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
  private error: string | undefined;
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
    if (this.active) this.onChange({ history: this.history, pending: this.pending.length, status, storageWarning: this.storageWarning, error: this.error });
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

  private async send(batch: T[], rejected: Set<string>): Promise<void> {
    try {
      const response = await this.api.save(batch);
      if (!this.active) return;
      const ids = new Set(response.ids);
      if (batch.some(row => !ids.has(row.id))) throw new Error('Сервер не подтвердил сохранение ответов');
      this.reloadPending();
      for (const row of batch) this.acknowledged.add(row.id);
      this.history = this.config.merge(this.history, this.pending);
      // Cache first: even if a later batch or GET fails, uploaded rows remain visible.
      this.persistCache();
      this.pending = this.pending.filter(row => !this.acknowledged.has(row.id));
      this.persistPending();
      this.publish();
    } catch (error) {
      if (!this.active) return;
      if (!this.config.isolateRejected?.(error)) throw error;
      if (batch.length === 1) {
        rejected.add(batch[0].id);
        this.error = error instanceof Error ? error.message.slice(0, 250) : 'Сервер отклонил ответ';
        return;
      }
      const mid = Math.floor(batch.length / 2);
      await this.send(batch.slice(0, mid), rejected);
      if (this.active) await this.send(batch.slice(mid), rejected);
    }
  }

  private async run(): Promise<void> {
    try {
      const rejected = new Set<string>();
      do {
        this.rerun = false;
        if (!rejected.size) this.error = undefined;
        this.reloadPending();
        this.history = this.config.merge(this.history, this.pending);
        this.publish('syncing');
        while (this.active) {
          const batch = this.pending.filter(row => !rejected.has(row.id)).slice(0, BATCH_SIZE);
          if (!batch.length) break;
          await this.send(batch, rejected);
        }
        if (!this.active) return;
        const server = await this.api.load();
        if (!this.active) return;
        this.reloadPending();
        // Keep unsent answers visible; never remove them before acknowledgement.
        this.history = this.config.merge(this.pending, server);
        this.persistCache();
        if (rejected.size && this.pending.length) this.error = 'Сервер отклонил ' + rejected.size + ' ответ(ов). Они сохранены в очереди. ' + (this.error ?? '');
        this.publish(this.pending.length ? 'offline' : 'synced');
      } while (this.rerun && this.active);
    } catch (error) {
      this.error = error instanceof Error ? error.message.slice(0, 250) : 'Ошибка синхронизации';
      this.persistCache();
      this.publish('offline');
    }
  }

  dispose() { this.active = false; }
}
