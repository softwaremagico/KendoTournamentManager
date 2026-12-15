import type { Mock, MockedObject } from "vitest";
import { HttpClient, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { EnvironmentService } from '../environment.service';
import { RxStompService } from '../websockets/rx-stomp.service';
import { ActivityService } from './rbac/activity.service';
import { LoginService } from './login.service';
import { UserRoles } from './rbac/user-roles';
import { UserSessionService } from './user-session.service';
import { AuthenticatedUser } from '../models/authenticated-user';

describe('LoginService', () => {
    let http: MockedObject<HttpClient>;
    let environment: MockedObject<EnvironmentService>;
    let activities: MockedObject<ActivityService>;
    let router: MockedObject<Router>;
    let session: MockedObject<UserSessionService>;
    let rxStomp: MockedObject<RxStompService>;
    let service: LoginService;

    beforeEach(() => {
        http = {
            post: vi.fn().mockName("HttpClient.post"),
            get: vi.fn().mockName("HttpClient.get")
        } as unknown as MockedObject<HttpClient>;
        environment = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        } as unknown as MockedObject<EnvironmentService>;
        environment.getBackendUrl.mockReturnValue('/backend');
        activities = {
            setRoles: vi.fn().mockName("ActivityService.setRoles")
        } as unknown as MockedObject<ActivityService>;
        router = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        session = {
            forgetLegacyToken: vi.fn().mockName("UserSessionService.forgetLegacyToken"),
            isTokenExpired: vi.fn().mockName("UserSessionService.isTokenExpired"),
            isLoggedIn: vi.fn().mockName("UserSessionService.isLoggedIn"),
            getExpirationDate: vi.fn().mockName("UserSessionService.getExpirationDate"),
            setExpirationDate: vi.fn().mockName("UserSessionService.setExpirationDate"),
            setLocalUser: vi.fn().mockName("UserSessionService.setLocalUser"),
            setUser: vi.fn().mockName("UserSessionService.setUser"),
            getUser: vi.fn().mockName("UserSessionService.getUser"),
            clearToken: vi.fn().mockName("UserSessionService.clearToken")
        } as unknown as MockedObject<UserSessionService>;
        session.getExpirationDate.mockReturnValue(null);
        session.getUser.mockReturnValue(undefined);
        session.isTokenExpired.mockReturnValue(true);
        rxStomp = {
            activate: vi.fn().mockName("RxStompService.activate"),
            deactivate: vi.fn().mockName("RxStompService.deactivate")
        } as unknown as MockedObject<RxStompService>;
        service = new LoginService(http, environment, activities, router, session, rxStomp);
    });

    it('does not expose an access token and reads identity from stored metadata', () => {
        expect(service.isLoggedIn()).toBe(false);
        expect(service.getJwtExpirationValue()).toBe(0);
        expect(service.getTenantId()).toBeNull();
        expect(service.getJwtRoles()).toEqual([]);
        expect(session.forgetLegacyToken).toHaveBeenCalled();
    });

    it('reads tenant and roles from the non-secret user metadata', () => {
        const user: AuthenticatedUser = userWithRoles([UserRoles.ADMIN, UserRoles.VIEWER]);
        user.tenantId = 7;
        session.getUser.mockReturnValue(user);
        session.isTokenExpired.mockReturnValue(false);

        expect(service.isLoggedIn()).toBe(true);
        expect(service.getTenantId()).toBe(7);
        expect(service.getJwtRoles()).toEqual(['ADMIN', 'VIEWER']);
    });

    it('posts credentials and reads non-secret authentication headers from the response', () => {
        const headers = new HttpHeaders({
            Expires: '123', 'X-Session': 'session', 'X-Tenant-Id': '9', 'X-Roles': 'ADMIN,VIEWER'
        });
        const response = new HttpResponse({ body: { username: 'aki', roles: [] } as any, headers });
        (http.post as Mock).mockReturnValue(of(response));

        service.login('aki', 'password').subscribe(user => {
            expect(user.username).toBe('aki');
            expect(user.expires).toBe(123);
            expect(user.session).toBe('session');
            expect(user.tenantId).toBe(9);
            expect(user.roles).toEqual([UserRoles.ADMIN, UserRoles.VIEWER]);
        });

        expect(http.post).toHaveBeenCalledWith('/backend/auth/public/login', { username: 'aki', password: 'password' }, expect.any(Object));
    });

    it('clears the session, the websocket and the server cookies on logout', () => {
        (http.post as Mock).mockReturnValue(of(new HttpResponse()));
        service.logout();
        expect(session.clearToken).toHaveBeenCalled();
        expect(activities.setRoles).toHaveBeenCalledWith([]);
        expect(rxStomp.deactivate).toHaveBeenCalled();
        expect(http.post).toHaveBeenCalledWith('/backend/auth/logout', {}, expect.any(Object));
        expect(localStorage.getItem('account')).toBeNull();
        expect(localStorage.getItem('tournamentId')).toBeNull();
    });

    it('establishes a guest session from the authentication headers', () => {
        (http.post as Mock).mockReturnValue(of(authResponse(1000)));
        const callback = vi.fn().mockName('callback');

        service.setGuestUserSession(7, 'ticket-123', callback);

        expect(http.post).toHaveBeenCalledWith('/backend/auth/public/login/guest', expect.objectContaining({ tournamentId: 7, ticket: 'ticket-123' }), expect.any(Object));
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
        (http.post as Mock).mockReturnValue(of(authResponse(1000)));
        const callback = vi.fn().mockName('callback');

        service.setParticipantUserSession('temporal-token', callback);

        expect(http.post).toHaveBeenCalledWith('/backend/auth/public/participant/token', expect.objectContaining({ content: 'temporal-token' }), expect.any(Object));
        expect(localStorage.getItem('account')).toBe('participant');
        expect(callback).toHaveBeenCalled();

        (http.post as Mock).mockReturnValue(throwError(() => new Error('invalid token')));
        service.setParticipantUserSession('invalid', (): void => { });
        expect(router.navigate).toHaveBeenCalledWith(['/']);
    });

    it('selects a tenant and refreshes roles from the backend', () => {
        (http.post as Mock).mockReturnValue(of(authResponse(1000, 9)));

        let selectedTenant: number | undefined;
        service.selectTenant(9).subscribe(user => selectedTenant = user.tenantId);
        expect(http.post).toHaveBeenCalledWith('/backend/auth/tenants/9/select', {}, expect.any(Object));
        expect(selectedTenant).toBe(9);

        const user: AuthenticatedUser = userWithRoles([]);
        session.getUser.mockReturnValue(user);
        session.isTokenExpired.mockReturnValue(false);
        (http.get as Mock).mockReturnValue(of(['EDITOR']));
        service.refreshDataFormJwt();
        expect(activities.setRoles).toHaveBeenCalledWith([UserRoles.EDITOR]);
    });

    it('applies renew responses and stops when the server returns invalid data', () => {
        vi.spyOn(console, 'error').mockReturnValue(undefined);
        try {
            const now: number = Date.now();
            const callback = vi.fn().mockName('callback');
            const renewed = new HttpResponse({ headers: new HttpHeaders({ Expires: String(now + 120000) }) });

            (service as any).handleRenewResponse(renewed, callback);

            expect(callback).toHaveBeenCalledWith(now + 120000);
            expect(session.setExpirationDate).toHaveBeenCalledWith(now + 120000);

            (service as any).handleRenewResponse(new HttpResponse({ headers: new HttpHeaders({}) }), callback);
            expect(console.error).toHaveBeenCalledWith('Server returned invalid renew response');

            service.autoRenewToken(0, callback);
            expect((service as any).interval).toBeNull();
        }
        finally {
            service.autoRenewToken(0, (): void => { });
        }
    });

    it('renews using POST', () => {
        (http.post as Mock).mockReturnValue(of(new HttpResponse()));
        (service as any).renew().subscribe();
        expect(http.post).toHaveBeenCalledWith('/backend/auth/jwt/renew', {}, { observe: 'response' });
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
            body: { username: 'aki', roles: ['ADMIN'], tenantId },
            headers: new HttpHeaders({
                Expires: String(expires), 'X-Session': 'session-id', 'X-Tenant-Id': String(tenantId), 'X-Roles': 'ADMIN'
            })
        });
    }
});
