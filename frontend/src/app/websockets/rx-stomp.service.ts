import {Injectable} from '@angular/core';
import {RxStomp, RxStompState} from "@stomp/rx-stomp";
import {Observable, Subject} from "rxjs";
import {distinctUntilChanged, map} from "rxjs/operators";

/**
 * UI-friendly connection state derived from the STOMP lifecycle.
 */
export type WebSocketConnectionStatus = 'connected' | 'connecting' | 'disconnected';

@Injectable({
  providedIn: 'root'
})
export class RxStompService extends RxStomp {

  private readonly reconnectedSubject: Subject<void> = new Subject<void>();
  private readonly sessionExpiredSubject: Subject<void> = new Subject<void>();
  private hasConnectedOnce: boolean = false;
  private stoppingForExpiredSession: boolean = false;

  /** Emits after the socket is established again, never on the initial connection. */
  readonly reconnected$: Observable<void> = this.reconnectedSubject.asObservable();

  /** Emits when a connection attempt is aborted because the local session expired. */
  readonly sessionExpired$: Observable<void> = this.sessionExpiredSubject.asObservable();

  /** Connection state with consecutive duplicates removed. */
  readonly connectionStatus$: Observable<WebSocketConnectionStatus> = this.connectionState$.pipe(
    map((state: RxStompState): WebSocketConnectionStatus => RxStompService.toConnectionStatus(state)),
    distinctUntilChanged()
  );

  constructor() {
    super();
    this.connectionState$.pipe(distinctUntilChanged()).subscribe((state: RxStompState): void => {
      if (state === RxStompState.OPEN) {
        if (this.hasConnectedOnce) {
          this.reconnectedSubject.next();
        }
        this.hasConnectedOnce = true;
      }
    });
  }

  private static toConnectionStatus(state: RxStompState): WebSocketConnectionStatus {
    switch (state) {
      case RxStompState.OPEN:
        return 'connected';
      case RxStompState.CONNECTING:
        return 'connecting';
      default:
        return 'disconnected';
    }
  }

  /**
   * Stops the automatic reconnection loop when the session is no longer valid.
   * Without this the client would keep retrying a connection the backend rejects,
   * draining battery and hiding the real cause (the user must log in again).
   */
  stopForExpiredSession(): void {
    if (this.stoppingForExpiredSession) {
      return;
    }
    this.stoppingForExpiredSession = true;
    this.sessionExpiredSubject.next();
    void this.deactivate().finally((): void => {
      this.stoppingForExpiredSession = false;
    });
  }

  override deactivate(options?: { force?: boolean }): Promise<void> {
    // A later activate() must be treated as a first connection again.
    this.hasConnectedOnce = false;
    return super.deactivate(options);
  }
}
