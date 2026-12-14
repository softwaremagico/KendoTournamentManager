import {Injectable} from '@angular/core';
import {BehaviorSubject, Observable} from 'rxjs';
import {distinctUntilChanged} from 'rxjs/operators';

/**
 * Tracks the browser online/offline state.
 *
 * The WebSocket status is intentionally not mixed in here: a socket can be
 * reconnecting while the network is still up, and the offline queue only cares
 * about whether HTTP requests can leave the device.
 */
@Injectable({
  providedIn: 'root'
})
export class NetworkStatusService {
  private readonly onlineSubject: BehaviorSubject<boolean> =
    new BehaviorSubject<boolean>(NetworkStatusService.currentlyOnline());

  /** Emits whenever the browser reports a new connectivity state. */
  readonly online$: Observable<boolean> = this.onlineSubject.asObservable().pipe(distinctUntilChanged());

  private readonly handleOnline = (): void => this.onlineSubject.next(true);
  private readonly handleOffline = (): void => this.onlineSubject.next(false);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      this.onlineSubject.next(NetworkStatusService.currentlyOnline());
    }
  }

  isOnline(): boolean {
    return NetworkStatusService.currentlyOnline();
  }

  /** Removes the listeners; only needed when a test creates isolated instances. */
  destroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
  }

  private static currentlyOnline(): boolean {
    return typeof navigator === 'undefined' || navigator.onLine;
  }
}
