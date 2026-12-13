import {HttpErrorResponse} from '@angular/common/http';
import {TimeoutError} from 'rxjs';
import {isAuthSessionErrorStatus} from '../interceptors/auth-session-error';

/**
 * Network failures that are worth retrying later. A status of 0 happens when the
 * browser cannot reach the server at all (offline, DNS failure, connection
 * reset); the 5xx gateway codes usually mean a proxy or the server is
 * temporarily unavailable. A timeout covers connections that stay open but
 * never answer, which is common when a Wi-Fi network disappears.
 */
export function isTransientNetworkError(error: unknown): boolean {
  return error instanceof TimeoutError
    || (error instanceof HttpErrorResponse
      && (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504));
}

/**
 * The request was rejected because the session is no longer valid. The global
 * session handling already redirects to the login page, so retries must stop
 * instead of looping.
 */
export function isSessionRejectedError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && isAuthSessionErrorStatus(error.status);
}
