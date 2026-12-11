import {ChangeDetectionStrategy, Component, OnDestroy, OnInit} from '@angular/core';
import {Router} from '@angular/router';
import {TranslocoPipe} from '@jsverse/transloco';
import {Subject, takeUntil} from 'rxjs';
import {LoggedInService} from '../../interceptors/logged-in.service';
import {logoutAndRedirectToLogin} from '../../interceptors/auth-session-error';
import {LoginService} from '../../services/login.service';
import {MessageService} from '../../services/message.service';
import {RxStompService, WebSocketConnectionStatus} from '../../websockets/rx-stomp.service';

export type ConnectionIndicator = 'hidden' | 'reconnecting' | 'restored';

/**
 * Global live-updates indicator.
 *
 * Shows that live data is being retried after a connection loss and, once the
 * socket is back, that the views are resynchronising with the backend.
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
              private readonly router: Router) {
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
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.destroySubject.next();
    this.destroySubject.complete();
  }

  private updateIndicator(): void {
    if (!this.loggedIn) {
      this.hide();
      return;
    }
    if (this.connected) {
      this.clearReconnectingTimer();
      if (this.wasReconnecting) {
        this.wasReconnecting = false;
        this.showRestored();
      } else if (this.indicator !== 'restored') {
        this.indicator = 'hidden';
      }
    } else {
      this.scheduleReconnecting();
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
      if (this.loggedIn && !this.connected) {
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
      if (this.connected) {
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
