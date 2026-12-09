import {Injectable} from '@angular/core';
import {HttpClient, HttpHeaders, HttpResponse} from "@angular/common/http";
import {Observable} from "rxjs";
import {map, tap} from "rxjs/operators";

import {AuthenticatedUser} from "../models/authenticated-user";
import {EnvironmentService} from "../environment.service";
import {Router} from "@angular/router";
import {ActivityService} from "./rbac/activity.service";
import {AuthGuestRequest} from "./models/auth-guest-request";
import {TemporalToken} from "./models/temporal-token";
import {UserRoles} from "./rbac/user-roles";
import {UserSessionService} from "./user-session.service";
import {RbacService} from "./rbac/rbac.service";
import {RxStompService} from '../websockets/rx-stomp.service';

/**
 * Angular service that manages authentication state for the Kendo Tournament Manager.
 *
 * Handles four authentication flows:
 * 1. **Standard login** — username + password → HttpOnly session cookie + expiry metadata.
 * 2. **Guest login** — tournament ID only → limited-privilege session cookie (QR-code access).
 * 3. **Participant login** — participant token (from QR code) → self-service session cookie.
 * 4. **Token renewal** — proactive background renewal scheduled
 *    {@link JWT_RENEW_MARGIN} ms before expiry.
 *
 * The access token is never stored in JavaScript: the browser receives an
 * `HttpOnly` cookie and only non-secret identity metadata (expiry, roles, tenant
 * and session correlation id) is persisted. Role-based access control is evaluated
 * by {@link RbacService} and {@link ActivityService} using the roles returned by the
 * backend.
 */
@Injectable({
  providedIn: 'root'
})
export class LoginService {

  private readonly baseUrl: string = this.environmentService.getBackendUrl() + '/auth';
  static readonly JWT_RENEW_MARGIN: number = 20000;
  private interval: ReturnType<typeof setInterval> | null;

  constructor(private readonly http: HttpClient, private readonly environmentService: EnvironmentService,
               private readonly activityService: ActivityService, private readonly router: Router, private readonly userSessionService: UserSessionService,
               private readonly rxStompService: RxStompService) {
    this.userSessionService.forgetLegacyToken();
    const expiration: number = this.getJwtExpirationValue();
    if (this.userSessionService.isLoggedIn && expiration > Date.now()) {
      this.autoRenewToken(expiration, (): void => {
      });
    } else if (expiration > 0) {
      this.userSessionService.clearToken();
    }
  }

  login(username: string, password: string): Observable<AuthenticatedUser> {
    const url: string = `${this.baseUrl}/public/login`;
    const body = {
      username: username,
      password: password
    };
    return this.http.post<AuthenticatedUser>(url, body, {
      headers: new HttpHeaders({'Content-Type': 'application/json'}),
      responseType: 'json',
      observe: 'response'
    })
      .pipe(
        map((response: HttpResponse<AuthenticatedUser>) => this.withAuthHeaders(response)));
  }

  loginAsGuest(tournamentId: number, ticket?: string): Observable<AuthenticatedUser> {
    const url: string = `${this.baseUrl}/public/login/guest`;
    return this.http.post<AuthenticatedUser>(url, new AuthGuestRequest(tournamentId, ticket), {
      headers: new HttpHeaders({'Content-Type': 'application/json'}),
      responseType: 'json',
      observe: 'response'
    })
      .pipe(
        map((response: HttpResponse<AuthenticatedUser>) => this.withAuthHeaders(response)));
  }

  selectTenant(tenantId: number): Observable<AuthenticatedUser> {
    return this.http.post<AuthenticatedUser>(`${this.baseUrl}/tenants/${tenantId}/select`, {}, {
      observe: 'response'
    }).pipe(map((response: HttpResponse<AuthenticatedUser>) => this.withAuthHeaders(response)));
  }

  loginAsParticipant(temporalToken: string): Observable<AuthenticatedUser> {
    const url: string = `${this.baseUrl}/public/participant/token`;
    return this.http.post<AuthenticatedUser>(url, new TemporalToken(temporalToken), {
      headers: new HttpHeaders({'Content-Type': 'application/json'}),
      responseType: 'json',
      observe: 'response'
    })
      .pipe(
        map((response: HttpResponse<AuthenticatedUser>) => this.withAuthHeaders(response)));
  }

  /**
   * The backend never returns the access token to browser clients. Only the
   * non-secret metadata needed by the UI is read from the response headers.
   */
  private withAuthHeaders(response: HttpResponse<AuthenticatedUser>): AuthenticatedUser {
    const authenticatedUser: AuthenticatedUser = response.body as AuthenticatedUser;
    const rolesHeader: string | null = response.headers.get('X-Roles');
    authenticatedUser.roles = rolesHeader !== null
      ? UserRoles.getByKeys(rolesHeader.split(',').map((role: string): string => role.trim()).filter((role: string): boolean => role.length > 0))
      : UserRoles.getByKeys(authenticatedUser.roles as unknown as string[]);
    authenticatedUser.expires = Number(response.headers.get('Expires') ?? 0);
    authenticatedUser.session = response.headers.get('X-Session') ?? '';
    const tenantHeader: string | null = response.headers.get('X-Tenant-Id');
    if (tenantHeader !== null) {
      authenticatedUser.tenantId = Number(tenantHeader);
    }
    return authenticatedUser;
  }

  setGuestUserSession(tournamentId: number, ticket: string | undefined,
                      callback: () => void): void {
    this.loginAsGuest(tournamentId, ticket).subscribe({
      next: (authenticatedUser: AuthenticatedUser): void => {
        this.setAuthenticatedUser(authenticatedUser, callback);
        localStorage.setItem('account', 'guest');
        localStorage.setItem('tournamentId', tournamentId + "");
      },
      error: (): void => {
        void this.router.navigate(["/"]);
      }
    });
  }

  setParticipantUserSession(temporalToken: string, callback: () => void): void {
    this.loginAsParticipant(temporalToken).subscribe({
      next: (authenticatedUser: AuthenticatedUser): void => {
        this.setAuthenticatedUser(authenticatedUser, callback);
        localStorage.setItem('account', 'participant');
      },
      error: (): void => {
        void this.router.navigate(["/"]);
      }
    });
  }

  setAuthenticatedUser(authenticatedUser: AuthenticatedUser, callback: () => void): void {
    this.userSessionService.setExpirationDate(authenticatedUser.expires);
    this.userSessionService.setLocalUser(authenticatedUser);
    this.userSessionService.setUser(authenticatedUser, true);
    this.autoRenewToken(authenticatedUser.expires, (): void => {
    });
    this.activityService.setRoles(authenticatedUser.roles);
    localStorage.setItem('username', authenticatedUser.username);
    localStorage.setItem('session', authenticatedUser.session);
    this.rxStompService.activate();
    callback();
  }

  public refreshDataFormJwt(): void {
    if (!this.isLoggedIn()) {
      return;
    }
    this.getUserRoles().subscribe({
      next: (_roles: string[]): void => {
        const roles: UserRoles[] = UserRoles.getByKeys(_roles);
        this.activityService.setRoles(roles);
        const user: AuthenticatedUser | undefined = this.userSessionService.getUser();
        if (user) {
          user.roles = roles;
          this.userSessionService.setUser(user, true);
        }
      },
      error: (): void => {
        // A 401 is handled globally by HttpErrorInterceptor.
      }
    });
  }

  logout(): void {
    void this.rxStompService.deactivate();
    this.clearSession();
    // Best effort: the cookies are cleared by the backend, but local state must
    // be forgotten even when the server is unreachable.
    this.http.post(`${this.baseUrl}/logout`, {}, {observe: 'response'}).subscribe({
      error: (): void => {
      }
    });
  }

  private clearSession(): void {
    this.userSessionService.clearToken();
    this.activityService.setRoles([]);
    localStorage.removeItem('account');
    localStorage.removeItem('tournamentId');
    localStorage.removeItem('username');
    localStorage.removeItem('session');
  }

  /**
   * A session is considered active while the non-secret expiry metadata is still
   * in the future and the identity was persisted. The backend remains the source
   * of truth and rejects any request once the cookie is invalid.
   */
  public isLoggedIn(): boolean {
    return !this.userSessionService.isTokenExpired();
  }

  public getJwtExpirationValue(): number {
    return Number(this.userSessionService.getExpirationDate()?.getTime() ?? 0);
  }

  /** Tenant shown in the UI, read from the non-secret metadata returned on login. */
  getTenantId(): number | null {
    const tenantId: number | undefined = this.userSessionService.getUser()?.tenantId;
    return typeof tenantId === 'number' ? tenantId : null;
  }

  /** Roles of the current session, used to avoid opening unauthorized sockets. */
  getJwtRoles(): string[] {
    return (this.userSessionService.getUser()?.roles ?? []).map((role: UserRoles): string => role.toString());
  }

  public autoRenewToken(expiration: number, callback: (expiration: number) => void): void {
    this.clearRenewInterval();
    if (expiration > Date.now()) {
      this.setIntervalRenew(expiration, callback);
    }
  }

  private clearRenewInterval(): void {
    if (this.interval != null) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  private stopAutoRenew(reason: string): void {
    console.error(reason);
    this.clearRenewInterval();
  }

  private getRenewedSession(response: HttpResponse<unknown>): { expiration: number } | null {
    const expiration: number = Number(response.headers.get('Expires'));
    if (!expiration || Number.isNaN(expiration)) {
      return null;
    }
    return {expiration};
  }

  private handleRenewResponse(response: HttpResponse<unknown>, callback: (expiration: number) => void): void {
    const renewedSession = this.getRenewedSession(response);
    if (!renewedSession) {
      this.stopAutoRenew('Server returned invalid renew response');
      return;
    }
    const renewValue: number = renewedSession.expiration - Date.now() - LoginService.JWT_RENEW_MARGIN;
    callback(renewedSession.expiration);
    this.userSessionService.setExpirationDate(renewedSession.expiration);
    this.autoRenewToken(renewedSession.expiration, callback);
    if (renewValue <= 0) {
      // Expiration metadata was refreshed but the margin is already behind us.
      console.warn('Renewed session expires before the renewal margin.');
    }
  }

  private setIntervalRenew(expiration: number, callback: (expiration: number) => void): void {
    const timeout: number = Math.max(1000, expiration - Date.now() - LoginService.JWT_RENEW_MARGIN);
    this.interval = setInterval((): void => {
      this.renew().subscribe({
        next: (response: HttpResponse<unknown>): void => {
          this.handleRenewResponse(response, callback);
        },
        error: (): void => {
          this.stopAutoRenew('JWT renewal failed');
        }
      });
    }, timeout);
  }

  getUserRoles(): Observable<string[]> {
    const url: string = `${this.baseUrl}/roles`;
    return this.http.get<string[]>(url)
      .pipe(
        tap({
          next: (_roles: string[]) => console.info(`Obtained '${_roles}' roles!`)
        })
      );
  }

  private renew(): Observable<HttpResponse<unknown>> {
    return this.http.post<unknown>(`${this.baseUrl}/jwt/renew`, {}, {observe: 'response'}).pipe(
      tap({
        next: () => console.info(`Renewing JWT successfully!`)
      })
    );
  }
}
