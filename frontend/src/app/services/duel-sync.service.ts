import {Injectable, OnDestroy} from '@angular/core';
import {BehaviorSubject, Observable, Subject, firstValueFrom} from 'rxjs';
import {takeUntil} from 'rxjs/operators';
import {Duel} from '../models/duel';
import {LoggedInService} from '../interceptors/logged-in.service';
import {RxStompService} from '../websockets/rx-stomp.service';
import {isSessionRejectedError, isTransientNetworkError} from '../utils/network-error';
import {DuelConflict, DuelQueueEntry, DuelQueueService} from './duel-queue.service';
import {DuelService} from './duel.service';
import {MessageService} from './message.service';
import {NetworkStatusService} from './network-status.service';

export type ConflictResolution = 'local' | 'server';

type SyncOutcome = 'done' | 'retry' | 'stop';

/**
 * Replays the queued duel updates when the device is online again.
 *
 * Every entry is checked against the current server version before it is sent:
 *
 * - if the server already holds the same score, the entry is considered applied
 *   (this makes a retry after a lost response idempotent);
 * - if the server state changed since the action was queued, a conflict is
 *   stored instead of silently overwriting the newer data;
 * - otherwise the local snapshot is pushed.
 */
@Injectable({
  providedIn: 'root'
})
export class DuelSyncService implements OnDestroy {
  static readonly RETRY_DELAY_MS: number = 5000;

  private readonly conflictsSubject: BehaviorSubject<DuelConflict[]> = new BehaviorSubject<DuelConflict[]>([]);
  private readonly destroySubject: Subject<void> = new Subject<void>();
  private flushPromise?: Promise<void>;
  private retryTimer?: ReturnType<typeof setTimeout>;

  readonly pendingCount$: Observable<number> = this.duelQueue.pendingCount$;
  readonly online$: Observable<boolean> = this.networkStatus.online$;
  readonly conflicts$: Observable<DuelConflict[]> = this.conflictsSubject.asObservable();

  constructor(private readonly duelService: DuelService, private readonly duelQueue: DuelQueueService,
              private readonly networkStatus: NetworkStatusService, private readonly messageService: MessageService,
              private readonly rxStompService: RxStompService, private readonly loggedInService: LoggedInService) {
    this.conflictsSubject.next(this.duelQueue.getConflicts());
    this.duelQueue.conflicts$.pipe(takeUntil(this.destroySubject)).subscribe((conflicts: DuelConflict[]): void =>
      this.conflictsSubject.next(conflicts));
    this.loggedInService.isUserLoggedIn.pipe(takeUntil(this.destroySubject)).subscribe((loggedIn: boolean): void => {
      if (loggedIn) {
        void this.flush();
      } else {
        this.clearRetry();
      }
    });
    this.networkStatus.online$.pipe(takeUntil(this.destroySubject)).subscribe((online: boolean): void => {
      if (online) {
        void this.flush();
      } else {
        this.clearRetry();
      }
    });
    this.rxStompService.reconnected$.pipe(takeUntil(this.destroySubject)).subscribe((): void => {
      void this.flush();
    });
    this.duelQueue.pendingCount$.pipe(takeUntil(this.destroySubject)).subscribe((count: number): void => {
      if (count > 0) {
        this.scheduleRetry();
      } else {
        this.clearRetry();
      }
    });
    if (this.loggedInService.isUserLoggedIn.value) {
      void this.flush();
    }
  }

  ngOnDestroy(): void {
    this.clearRetry();
    this.destroySubject.next();
    this.destroySubject.complete();
  }

  /**
   * Tries to send every queued duel, oldest first. Safe to call repeatedly: an
   * in-flight run is shared instead of starting a second one.
   */
  flush(): Promise<void> {
    if (this.flushPromise) {
      return this.flushPromise;
    }
    if (!this.networkStatus.isOnline() || !this.loggedInService.isUserLoggedIn.value) {
      return Promise.resolve();
    }
    this.clearRetry();
    this.flushPromise = this.runFlush().finally((): void => {
      this.flushPromise = undefined;
    });
    return this.flushPromise;
  }

  private async runFlush(): Promise<void> {
    let shouldRetry: boolean = false;
    for (const entry of this.duelQueue.pending()) {
      if (!this.networkStatus.isOnline()) {
        shouldRetry = true;
        break;
      }
      const outcome: SyncOutcome = await this.synchronise(entry);
      if (outcome === 'retry') {
        shouldRetry = true;
        break;
      }
      if (outcome === 'stop') {
        break;
      }
    }
    if (shouldRetry) {
      this.scheduleRetry();
    }
  }

  /**
   * Applies a manual decision for a conflict. `server` discards the local
   * snapshot; `local` retries the local snapshot with the server timestamp it
   * conflicted with, so a further change still produces a new warning.
   */
  async resolveConflict(duelId: number, resolution: ConflictResolution): Promise<void> {
    const conflict: DuelConflict | undefined = this.duelQueue.getConflicts()
      .find((item: DuelConflict): boolean => item.duelId === duelId);
    if (!conflict) {
      return;
    }
    if (resolution === 'server') {
      this.duelQueue.removeConflict(duelId);
      return;
    }
    const base: number | undefined = DuelQueueService.timestamp(conflict.server.updatedAt);
    if (!this.networkStatus.isOnline()) {
      this.duelQueue.enqueue(conflict.local, base);
      this.duelQueue.removeConflict(duelId);
      return;
    }
    try {
      await firstValueFrom(this.duelService.push(conflict.local));
      this.duelQueue.removeConflict(duelId);
    } catch (error: unknown) {
      if (isTransientNetworkError(error)) {
        this.duelQueue.enqueue(conflict.local, base);
        this.duelQueue.removeConflict(duelId);
      } else {
        this.messageService.warningMessage('offlineSyncFailed');
      }
    }
  }

  private async synchronise(entry: DuelQueueEntry): Promise<SyncOutcome> {
    let server: Duel;
    try {
      server = await firstValueFrom(this.duelService.get(entry.duelId));
    } catch (error: unknown) {
      return this.classifyFailure(error);
    }
    if (DuelQueueService.sameScoringState(server, entry.duel)) {
      // The update reached the server but the response was lost.
      this.duelQueue.remove(entry.duelId);
      return 'done';
    }
    if (this.hasDiverged(entry, server)) {
      this.reportConflict(entry, server);
      return 'done';
    }
    try {
      await firstValueFrom(this.duelService.push(entry.duel));
      this.duelQueue.remove(entry.duelId);
      return 'done';
    } catch (error: unknown) {
      if (isSessionRejectedError(error) || isTransientNetworkError(error)) {
        return this.classifyFailure(error);
      }
      this.reportConflict(entry, server);
      return 'done';
    }
  }

  private classifyFailure(error: unknown): SyncOutcome {
    if (isSessionRejectedError(error)) {
      return 'stop';
    }
    if (isTransientNetworkError(error)) {
      return 'retry';
    }
    // A validation or server error will not fix itself by retrying forever.
    this.messageService.warningMessage('offlineSyncFailed');
    return 'stop';
  }

  private hasDiverged(entry: DuelQueueEntry, server: Duel): boolean {
    const base: number | undefined = entry.baseUpdatedAt;
    const current: number | undefined = DuelQueueService.timestamp(server.updatedAt);
    if (base === undefined || current === undefined) {
      // Without a reliable base timestamp an overwrite could hide changes made
      // on another device, so it is always treated as a conflict.
      return true;
    }
    return base !== current;
  }

  private reportConflict(entry: DuelQueueEntry, server: Duel): void {
    this.duelQueue.markConflict(entry, server);
    this.messageService.warningMessage('offlineConflictDetected');
  }

  private scheduleRetry(): void {
    if (this.retryTimer || !this.networkStatus.isOnline() || !this.loggedInService.isUserLoggedIn.value) {
      return;
    }
    this.retryTimer = setTimeout((): void => {
      this.retryTimer = undefined;
      void this.flush();
    }, DuelSyncService.RETRY_DELAY_MS);
  }

  private clearRetry(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
  }
}
