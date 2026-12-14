import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';
import {Duel} from '../models/duel';

/** A duel snapshot waiting to be sent to the backend. */
export interface DuelQueueEntry {
  duelId: number;
  duel: Duel;
  /** Last `updatedAt` seen from the backend before the offline edits started. */
  baseUpdatedAt?: number;
  queuedAt: number;
}

/** A queued duel that could not be applied because the server had newer data. */
export interface DuelConflict {
  duelId: number;
  local: Duel;
  server: Duel;
  queuedAt: number;
}

const PENDING_STORAGE_KEY = 'kendo-tournament.pending-duels.v1';
const CONFLICT_STORAGE_KEY = 'kendo-tournament.duel-conflicts.v1';

/**
 * Fields that make up the score state of a duel. Metadata such as `updatedAt`
 * is intentionally excluded: two duels can represent the same score and still
 * have a different timestamp.
 */
const SCORING_FIELDS: ReadonlyArray<keyof Duel> = [
  'competitor1Score',
  'competitor2Score',
  'competitor1ScoreTime',
  'competitor2ScoreTime',
  'competitor1Fault',
  'competitor2Fault',
  'competitor1FaultTime',
  'competitor2FaultTime',
  'finished',
  'duration',
  'totalDuration',
  'startedAt',
  'finishedAt',
  'substitute'
];

/**
 * Persists the duel updates made while the backend cannot be reached.
 *
 * The queue coalesces actions per duel: the latest snapshot wins, because every
 * PUT sends the whole duel and replaying every intermediate score would only
 * produce redundant writes. Entries and unresolved conflicts are stored in
 * `localStorage` so they survive a page reload.
 */
@Injectable({
  providedIn: 'root'
})
export class DuelQueueService {
  private readonly pendingSubject: BehaviorSubject<number> = new BehaviorSubject<number>(0);
  private readonly conflictsSubject: BehaviorSubject<DuelConflict[]> = new BehaviorSubject<DuelConflict[]>([]);
  private readonly entries: Map<number, DuelQueueEntry> = new Map<number, DuelQueueEntry>();
  private readonly conflicts: Map<number, DuelConflict> = new Map<number, DuelConflict>();

  /** Number of duels waiting to be synchronised. */
  readonly pendingCount$: Observable<number> = this.pendingSubject.asObservable();

  /** Conflicts that need a manual decision. */
  readonly conflicts$: Observable<DuelConflict[]> = this.conflictsSubject.asObservable();

  constructor() {
    this.restore();
  }

  pending(): DuelQueueEntry[] {
    return [...this.entries.values()].sort((first: DuelQueueEntry, second: DuelQueueEntry): number =>
      first.queuedAt - second.queuedAt);
  }

  pendingCount(): number {
    return this.entries.size;
  }

  /**
   * Queues the latest snapshot of a duel.
   *
   * @param duel the local state to send later.
   * @param forcedBaseUpdatedAt when the user explicitly resolves a conflict in
   *                            favour of the local version, this is the server
   *                            timestamp the overwrite was based on.
   */
  enqueue(duel: Duel, forcedBaseUpdatedAt?: number): void {
    if (duel.id === undefined || duel.id === null) {
      // A duel that has never been persisted cannot be retried by id.
      return;
    }
    const existing: DuelQueueEntry | undefined = this.entries.get(duel.id);
    this.entries.set(duel.id, {
      duelId: duel.id,
      duel: DuelQueueService.snapshot(duel),
      // Keep the timestamp of the last server version, not the one of the
      // intermediate offline edits.
      baseUpdatedAt: forcedBaseUpdatedAt ?? existing?.baseUpdatedAt ?? DuelQueueService.timestamp(duel.updatedAt),
      queuedAt: existing?.queuedAt ?? Date.now()
    });
    this.conflicts.delete(duel.id);
    this.persist();
    this.emitPending();
    this.emitConflicts();
  }

  remove(duelId: number): void {
    if (this.entries.delete(duelId)) {
      this.persist();
      this.emitPending();
    }
  }

  markConflict(entry: DuelQueueEntry, server: Duel): void {
    this.entries.delete(entry.duelId);
    this.conflicts.set(entry.duelId, {
      duelId: entry.duelId,
      local: entry.duel,
      server: DuelQueueService.snapshot(server),
      queuedAt: entry.queuedAt
    });
    this.persist();
    this.emitPending();
    this.emitConflicts();
  }

  getConflicts(): DuelConflict[] {
    return [...this.conflicts.values()].sort((first: DuelConflict, second: DuelConflict): number =>
      first.queuedAt - second.queuedAt);
  }

  removeConflict(duelId: number): void {
    if (this.conflicts.delete(duelId)) {
      this.persist();
      this.emitConflicts();
    }
  }

  /** Compares the score state, ignoring metadata and timestamps. */
  static sameScoringState(first: Duel, second: Duel): boolean {
    return DuelQueueService.fingerprint(first) === DuelQueueService.fingerprint(second);
  }

  /** Milliseconds of a timestamp, whether it is a `Date` or a serialized value. */
  static timestamp(value: unknown): number | undefined {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? undefined : value.getTime();
    }
    if (typeof value === 'string' && value.length > 0) {
      const parsed: number = Date.parse(value);
      return Number.isNaN(parsed) ? undefined : parsed;
    }
    return undefined;
  }

  private static fingerprint(duel: Duel): string {
    const source: Record<string, unknown> = duel as unknown as Record<string, unknown>;
    const values: unknown[] = SCORING_FIELDS.map((field: keyof Duel): unknown => {
      const value: unknown = source[field];
      if (field === 'startedAt' || field === 'finishedAt') {
        return DuelQueueService.timestamp(value) ?? null;
      }
      return value ?? null;
    });
    return JSON.stringify(values);
  }

  private static snapshot(duel: Duel): Duel {
    // Keep the in-memory snapshot identical to its localStorage representation,
    // including Date serialization and omission of undefined properties.
    const serialized: string = JSON.stringify(duel);
    return JSON.parse(serialized) as Duel;
  }

  private restore(): void {
    for (const entry of this.read<DuelQueueEntry[]>(PENDING_STORAGE_KEY, [])) {
      if (entry?.duelId !== undefined && entry.duel) {
        this.entries.set(entry.duelId, entry);
      }
    }
    for (const conflict of this.read<DuelConflict[]>(CONFLICT_STORAGE_KEY, [])) {
      if (conflict?.duelId !== undefined && conflict.local) {
        this.conflicts.set(conflict.duelId, conflict);
      }
    }
    this.emitPending();
    this.emitConflicts();
  }

  private persist(): void {
    this.write(PENDING_STORAGE_KEY, this.pending());
    this.write(CONFLICT_STORAGE_KEY, this.getConflicts());
  }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw: string | null = localStorage.getItem(key);
      return raw ? JSON.parse(raw) as T : fallback;
    } catch (error: unknown) {
      console.warn(`Could not read '${key}' from local storage`, error);
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error: unknown) {
      // A full or disabled storage must not break scoring; the actions stay in
      // memory and are retried until the page is closed.
      console.warn(`Could not write '${key}' to local storage`, error);
    }
  }

  private emitPending(): void {
    this.pendingSubject.next(this.entries.size);
  }

  private emitConflicts(): void {
    this.conflictsSubject.next(this.getConflicts());
  }
}
