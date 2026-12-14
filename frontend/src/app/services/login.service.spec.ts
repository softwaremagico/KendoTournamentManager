import {HttpClient, HttpHeaders, HttpResponse} from '@angular/common/http';
import {Router} from '@angular/router';
import {of, throwError} from 'rxjs';
import {EnvironmentService} from '../environment.service';
import {RxStompService} from '../websockets/rx-stomp.service';
import {ActivityService} from './rbac/activity.service';
import {LoginService} from './login.service';
import {UserRoles} from './rbac/user-roles';
import {UserSessionService} from './user-session.service';
import {AuthenticatedUser} from '../models/authenticated-user';

describe('LoginService', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let environment: jasmine.SpyObj<EnvironmentService>;
  let activities: jasmine.SpyObj<ActivityService>;
  let router: jasmine.SpyObj<Router>;
  let session: jasmine.SpyObj<UserSessionService>;
  let rxStomp: jasmine.SpyObj<RxStompService>;
  let service: LoginService;

  beforeEach(() => {
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['post', 'get']);
    environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue('/backend');
    activities = jasmine.createSpyObj<ActivityService>('ActivityService', ['setRoles']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    session = jasmine.createSpyObj<UserSessionService>('UserSessionService', [
      'forgetLegacyToken', 'isTokenExpired', 'isLoggedIn', 'getExpirationDate', 'setExpirationDate',
      'setLocalUser', 'setUser', 'getUser', 'clearToken'
    ]);
    session.getExpirationDate.and.returnValue(null);
    session.getUser.and.returnValue(undefined);
    session.isTokenExpired.and.returnValue(true);
    rxStomp = jasmine.createSpyObj<RxStompService>('RxStompService', ['activate', 'deactivate']);
    service = new LoginService(http, environment, activities, router, session, rxStomp);
  });

  it('does not expose an access token and reads identity from stored metadata', () => {
    expect(service.isLoggedIn()).toBeFalse();
    expect(service.getJwtExpirationValue()).toBe(0);
    expect(service.getTenantId()).toBeNull();
    expect(service.getJwtRoles()).toEqual([]);
    expect(session.forgetLegacyToken).toHaveBeenCalled();
  });

  it('reads tenant and roles from the non-secret user metadata', () => {
    const user: AuthenticatedUser = userWithRoles([UserRoles.ADMIN, UserRoles.VIEWER]);
    user.tenantId = 7;
    session.getUser.and.returnValue(user);
    session.isTokenExpired.and.returnValue(false);

    expect(service.isLoggedIn()).toBeTrue();
    expect(service.getTenantId()).toBe(7);
    expect(service.getJwtRoles()).toEqual(['ADMIN', 'VIEWER']);
  });

  it('posts credentials and reads non-secret authentication headers from the response', () => {
    const headers = new HttpHeaders({
      Expires: '123', 'X-Session': 'session', 'X-Tenant-Id': '9', 'X-Roles': 'ADMIN,VIEWER'
    });
    const response = new HttpResponse({body: {username: 'aki', roles: []} as any, headers});
    (http.post as jasmine.Spy).and.returnValue(of(response));

    service.login('aki', 'password').subscribe(user => {
      expect(user.username).toBe('aki');
      expect(user.expires).toBe(123);
      expect(user.session).toBe('session');
      expect(user.tenantId).toBe(9);
      expect(user.roles).toEqual([UserRoles.ADMIN, UserRoles.VIEWER]);
    });

    expect(http.post).toHaveBeenCalledWith('/backend/auth/public/login', {username: 'aki', password: 'password'}, jasmine.any(Object));
  });

  it('clears the session, the websocket and the server cookies on logout', () => {
    (http.post as jasmine.Spy).and.returnValue(of(new HttpResponse()));
    service.logout();
    expect(session.clearToken).toHaveBeenCalled();
    expect(activities.setRoles).toHaveBeenCalledWith([]);
    expect(rxStomp.deactivate).toHaveBeenCalled();
    expect(http.post).toHaveBeenCalledWith('/backend/auth/logout', {}, jasmine.any(Object));
    expect(localStorage.getItem('account')).toBeNull();
    expect(localStorage.getItem('tournamentId')).toBeNull();
  });

  it('establishes a guest session from the authentication headers', () => {
    (http.post as jasmine.Spy).and.returnValue(of(authResponse(1000)));
    const callback = jasmine.createSpy('callback');

    service.setGuestUserSession(7, 'ticket-123', callback);

    expect(http.post).toHaveBeenCalledWith('/backend/auth/public/login/guest',
      jasmine.objectContaining({tournamentId: 7, ticket: 'ticket-123'}), jasmine.any(Object));
    expect(session.setExpirationDate).toHaveBeenCalledWith(1000);
    expect(session.setUser).toHaveBeenCalled();
    expect(activities.setRoles).toHaveBeenCalledWith([UserRoles.ADMIN]);
    expect(session.setLocalUser).toHaveBeenCalled();
    expect(rxStomp.activate).toHaveBeenCalled();
    expect(localStorage.getItem('account')).toBe('guest');
    expect(localStorage.getItem('tournamentId')).toBe('7');
    expect(localStorage.getItem('username')).toBe('aki');
    expect(callback).toHaveBeenCalled();
  });

  it('establishes a participant session and redirects when the login fails', () => {
    (http.post as jasmine.Spy).and.returnValue(of(authResponse(1000)));
    const callback = jasmine.createSpy('callback');

    service.setParticipantUserSession('temporal-token', callback);

    expect(http.post).toHaveBeenCalledWith('/backend/auth/public/participant/token',
      jasmine.objectContaining({content: 'temporal-token'}), jasmine.any(Object));
    expect(localStorage.getItem('account')).toBe('participant');
    expect(callback).toHaveBeenCalled();

    (http.post as jasmine.Spy).and.returnValue(throwError(() => new Error('invalid token')));
    service.setParticipantUserSession('invalid', (): void => {});
    expect(router.navigate).toHaveBeenCalledWith(['/']);
  });

  it('selects a tenant and refreshes roles from the backend', () => {
    (http.post as jasmine.Spy).and.returnValue(of(authResponse(1000, 9)));

    let selectedTenant: number | undefined;
    service.selectTenant(9).subscribe(user => selectedTenant = user.tenantId);
    expect(http.post).toHaveBeenCalledWith('/backend/auth/tenants/9/select', {}, jasmine.any(Object));
    expect(selectedTenant).toBe(9);

    const user: AuthenticatedUser = userWithRoles([]);
    session.getUser.and.returnValue(user);
    session.isTokenExpired.and.returnValue(false);
    (http.get as jasmine.Spy).and.returnValue(of(['EDITOR']));
    service.refreshDataFormJwt();
    expect(activities.setRoles).toHaveBeenCalledWith([UserRoles.EDITOR]);
  });

  it('applies renew responses and stops when the server returns invalid data', () => {
    spyOn(console, 'error');
    try {
      const now: number = Date.now();
      const callback = jasmine.createSpy('callback');
      const renewed = new HttpResponse({headers: new HttpHeaders({Expires: String(now + 120000)})});

      (service as any).handleRenewResponse(renewed, callback);

      expect(callback).toHaveBeenCalledWith(now + 120000);
      expect(session.setExpirationDate).toHaveBeenCalledWith(now + 120000);

      (service as any).handleRenewResponse(new HttpResponse({headers: new HttpHeaders({})}), callback);
      expect(console.error).toHaveBeenCalledWith('Server returned invalid renew response');

      service.autoRenewToken(0, callback);
      expect((service as any).interval).toBeNull();
    } finally {
      service.autoRenewToken(0, (): void => {});
    }
  });

  it('renews using POST', () => {
    (http.post as jasmine.Spy).and.returnValue(of(new HttpResponse()));
    (service as any).renew().subscribe();
    expect(http.post).toHaveBeenCalledWith('/backend/auth/jwt/renew', {}, {observe: 'response'});
    expect(http.get).not.toHaveBeenCalled();
  });

  function userWithRoles(roles: UserRoles[]): AuthenticatedUser {
    const user: AuthenticatedUser = new AuthenticatedUser();
    user.username = 'aki';
    user.roles = roles;
    return user;
  }

  function authResponse(expires: number, tenantId: number = 9): HttpResponse<any> {
    return new HttpResponse({
      body: {username: 'aki', roles: ['ADMIN'], tenantId},
      headers: new HttpHeaders({
        Expires: String(expires), 'X-Session': 'session-id', 'X-Tenant-Id': String(tenantId), 'X-Roles': 'ADMIN'
      })
    });
  }
});
