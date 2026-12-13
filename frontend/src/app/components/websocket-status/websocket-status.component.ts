import {ChangeDetectionStrategy, Component, OnDestroy, OnInit} from '@angular/core';
import {Router} from '@angular/router';
import {TranslocoPipe} from '@jsverse/transloco';
import {Subject, takeUntil} from 'rxjs';
import {LoggedInService} from '../../interceptors/logged-in.service';
import {logoutAndRedirectToLogin} from '../../interceptors/auth-session-error';
import {LoginService} from '../../services/login.service';
import {MessageService} from '../../services/message.service';
import {DuelConflict} from '../../services/duel-queue.service';
import {ConflictResolution, DuelSyncService} from '../../services/duel-sync.service';
import {RxStompService, WebSocketConnectionStatus} from '../../websockets/rx-stomp.service';

export type ConnectionIndicator = 'hidden' | 'reconnecting' | 'restored' | 'offline' | 'syncing' | 'conflict';

/**
 * Global connection indicator.
 *
 * Combines the WebSocket lifecycle, the browser online state and the offline
 * duel queue: it shows when live data is retried, when scoring is being saved
 * only on the device and when a queued update conflicts with the server data.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-websocket-status',
    templateUrl: './websocket-status.component.html',
    styleUrls: ['./websocket-status.component.scss'],
    imports: [TranslocoPipe]
})
export class WebSocketStatusComponent implements OnInit, OnDestroy {
  static readonly RECONNECTING_DELAY_MS: number = 2000;
  static readonly RESTORED_DURATION_MS: number = 3000;

  indicator: ConnectionIndicator = 'hidden';
  pendingCount: number = 0;
  conflicts: DuelConflict[] = [];
  online: boolean = true;

  private loggedIn: boolean = false;
  private connected: boolean = false;
  private wasReconnecting: boolean = false;
  private sessionExpired: boolean = false;
  private reconnectingTimer?: ReturnType<typeof setTimeout>;
  private restoredTimer?: ReturnType<typeof setTimeout>;
  private readonly destroySubject: Subject<void> = new Subject<void>();

  constructor(private readonly rxStompService: RxStompService,
              private readonly loggedInService: LoggedInService,
              private readonly loginService: LoginService,
              private readonly messageService: MessageService,
              private readonly router: Router,
              private readonly duelSyncService: DuelSyncService) {
  }

  ngOnInit(): void {
    this.loggedInService.isUserLoggedIn.pipe(takeUntil(this.destroySubject)).subscribe((loggedIn: boolean): void => {
      this.loggedIn = loggedIn;
      if (loggedIn) {
        this.sessionExpired = false;
        this.updateIndicator();
      } else {
        this.hide();
      }
    });
    this.rxStompService.connectionStatus$.pipe(takeUntil(this.destroySubject)).subscribe((status: WebSocketConnectionStatus): void => {
      this.connected = status === 'connected';
      this.updateIndicator();
    });
    this.rxStompService.sessionExpired$.pipe(takeUntil(this.destroySubject)).subscribe((): void => this.handleExpiredSession());
    this.duelSyncService.online$.pipe(takeUntil(this.destroySubject)).subscribe((online: boolean): void => {
      this.online = online;
      this.updateIndicator();
    });
    this.duelSyncService.pendingCount$.pipe(takeUntil(this.destroySubject)).subscribe((pending: number): void => {
      this.pendingCount = pending;
      this.updateIndicator();
    });
    this.duelSyncService.conflicts$.pipe(takeUntil(this.destroySubject)).subscribe((conflicts: DuelConflict[]): void => {
      this.conflicts = conflicts;
      this.updateIndicator();
    });
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.destroySubject.next();
    this.destroySubject.complete();
  }

  /** Translation key of the current indicator message. */
  get indicatorKey(): string {
    switch (this.indicator) {
      case 'restored':
        return 'connectionRestored';
      case 'offline':
        return 'connectionOffline';
      case 'syncing':
        return 'connectionSyncing';
      case 'conflict':
        return 'connectionConflict';
      default:
        return 'connectionReconnecting';
    }
  }

  keepLocal(conflict: DuelConflict): void {
    this.resolve(conflict, 'local');
  }

  useServer(conflict: DuelConflict): void {
    this.resolve(conflict, 'server');
  }

  private resolve(conflict: DuelConflict, resolution: ConflictResolution): void {
    void this.duelSyncService.resolveConflict(conflict.duelId, resolution);
  }

  private updateIndicator(): void {
    if (!this.loggedIn) {
      this.hide();
      return;
    }
    if (this.conflicts.length > 0) {
      this.clearTimers();
      this.indicator = 'conflict';
      return;
    }
    if (!this.online) {
      this.clearTimers();
      this.wasReconnecting = true;
      this.indicator = 'offline';
      return;
    }
    if (!this.connected) {
      this.scheduleReconnecting();
      return;
    }
    this.clearReconnectingTimer();
    if (this.pendingCount > 0) {
      this.clearRestoredTimer();
      this.indicator = 'syncing';
      return;
    }
    if (this.wasReconnecting) {
      this.wasReconnecting = false;
      this.showRestored();
    } else if (this.indicator !== 'restored') {
      this.indicator = 'hidden';
    }
  }

  private scheduleReconnecting(): void {
    if (this.reconnectingTimer || this.indicator === 'reconnecting') {
      return;
    }
    this.clearRestoredTimer();
    this.indicator = 'hidden';
    // A reconnect usually succeeds within a few hundred milliseconds. Waiting
    // before showing the warning avoids flashing on every transient blip.
    this.reconnectingTimer = setTimeout((): void => {
      this.reconnectingTimer = undefined;
      if (this.loggedIn && this.online && !this.connected) {
        this.wasReconnecting = true;
        this.indicator = 'reconnecting';
      }
    }, WebSocketStatusComponent.RECONNECTING_DELAY_MS);
  }

  private showRestored(): void {
    this.clearReconnectingTimer();
    this.clearRestoredTimer();
    this.indicator = 'restored';
    this.restoredTimer = setTimeout((): void => {
      this.restoredTimer = undefined;
      if (this.connected && this.online) {
        this.indicator = 'hidden';
      }
    }, WebSocketStatusComponent.RESTORED_DURATION_MS);
  }

  private hide(): void {
    this.clearTimers();
    this.wasReconnecting = false;
    this.indicator = 'hidden';
  }

  private handleExpiredSession(): void {
    if (this.sessionExpired) {
      return;
    }
    this.sessionExpired = true;
    this.hide();
    logoutAndRedirectToLogin(this.router, this.loginService, this.messageService);
  }

  private clearTimers(): void {
    this.clearReconnectingTimer();
    this.clearRestoredTimer();
  }

  private clearReconnectingTimer(): void {
    if (this.reconnectingTimer) {
      clearTimeout(this.reconnectingTimer);
      this.reconnectingTimer = undefined;
    }
  }

  private clearRestoredTimer(): void {
    if (this.restoredTimer) {
      clearTimeout(this.restoredTimer);
      this.restoredTimer = undefined;
    }
  }
}
