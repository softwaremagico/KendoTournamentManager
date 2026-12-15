import type { MockedObject } from "vitest";
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { LoggedInService } from './logged-in.service';

describe('LoggedInService', () => {
    let routerSpy: MockedObject<any>;
    let loginServiceSpy: MockedObject<any>;
    let service: LoggedInService;

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<any>;
        loginServiceSpy = {
            isLoggedIn: vi.fn().mockName("LoginService.isLoggedIn"),
            refreshDataFormJwt: vi.fn().mockName("LoginService.refreshDataFormJwt")
        } as unknown as MockedObject<any>;
        service = new LoggedInService(routerSpy, loginServiceSpy, {} as any);
    });

    it('should block access and redirect to the login page when there is no session and the route is not whitelisted', () => {
        loginServiceSpy.isLoggedIn.mockReturnValue(false);

        const state = { url: '/admin/secure?page=2' } as RouterStateSnapshot;

        const canActivate = service.canActivate({} as ActivatedRouteSnapshot, state);

        expect(canActivate).toBe(false);
        expect(service.isUserLoggedIn.value).toBe(false);
        expect(loginServiceSpy.refreshDataFormJwt).not.toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledTimes(1);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/admin/secure?page=2' } });
    });

    it('allows an authenticated user and refreshes roles from the backend', () => {
        loginServiceSpy.isLoggedIn.mockReturnValue(true);
        localStorage.removeItem('account');

        const allowed: boolean = service.canActivate({} as ActivatedRouteSnapshot, { url: '/admin/secure' } as RouterStateSnapshot);

        expect(allowed).toBe(true);
        expect(loginServiceSpy.refreshDataFormJwt).toHaveBeenCalled();
        expect(service.isUserLoggedIn.value).toBe(true);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('allows whitelisted pages without a session', () => {
        loginServiceSpy.isLoggedIn.mockReturnValue(false);

        const allowed: boolean = service.canActivate({} as ActivatedRouteSnapshot, { url: '/tournaments/fights?id=7' } as RouterStateSnapshot);

        expect(allowed).toBe(true);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('allows the public registration page without a session and without role redirects', () => {
        loginServiceSpy.isLoggedIn.mockReturnValue(false);

        expect(service.canActivate({} as ActivatedRouteSnapshot, { url: '/register?invitation=jwt' } as RouterStateSnapshot)).toBe(true);
        expect(routerSpy.navigate).not.toHaveBeenCalled();

        loginServiceSpy.isLoggedIn.mockReturnValue(true);
        localStorage.setItem('account', 'participant');
        expect(service.userLoginPageDependingOnRoles('/register', '')).toBe(true);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
        localStorage.removeItem('account');
    });

    it('redirects guest and participant sessions to their permitted pages', () => {
        loginServiceSpy.isLoggedIn.mockReturnValue(true);

        localStorage.setItem('account', 'participant');
        expect(service.userLoginPageDependingOnRoles('/admin', '')).toBe(true);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/participants/statistics']);
        expect(service.userLoginPageDependingOnRoles('/participants/fights', '')).toBe(true);

        routerSpy.navigate.mockClear();
        localStorage.setItem('account', 'guest');
        expect(service.userLoginPageDependingOnRoles('/admin', '')).toBe(true);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/tournaments/fights']);
        localStorage.removeItem('account');
    });
});
