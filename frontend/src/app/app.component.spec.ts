import type { MockedObject } from "vitest";
import { BehaviorSubject } from 'rxjs';
import { AppComponent } from './app.component';
import { TranslocoService } from '@jsverse/transloco';
import { LoginService } from './services/login.service';
import { LoggedInService } from './interceptors/logged-in.service';
import { UserSessionService } from './services/user-session.service';
import { RbacService } from './services/rbac/rbac.service';
import { BiitIconService } from '@biit-solutions/wizardry-theme/icon';
import { ProjectModeChangedService } from './services/notifications/project-mode-changed.service';
import { ActivityService } from './services/rbac/activity.service';
import { AuthenticatedUser } from './models/authenticated-user';
import { Router, DefaultUrlSerializer } from '@angular/router';

describe('AppComponent', () => {
    let component: AppComponent;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let loginServiceSpy: MockedObject<LoginService>;
    let loggedInServiceMock: LoggedInService;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let biitIconServiceSpy: MockedObject<BiitIconService>;
    let projectModeChangedServiceMock: ProjectModeChangedService;
    let activityServiceSpy: MockedObject<ActivityService>;
    let router: Router;

    const loggedUser = {
        id: 1,
        username: 'admin',
        roles: ['ADMIN']
    } as unknown as AuthenticatedUser;

    beforeEach(() => {
        translocoServiceSpy = {
            getAvailableLangs: vi.fn().mockName("TranslocoService.getAvailableLangs"),
            setActiveLang: vi.fn().mockName("TranslocoService.setActiveLang")
        } as unknown as MockedObject<TranslocoService>;
        loginServiceSpy = {
            isLoggedIn: vi.fn().mockName("LoginService.isLoggedIn")
        } as unknown as MockedObject<LoginService>;
        userSessionServiceSpy = {
            getLanguage: vi.fn().mockName("UserSessionService.getLanguage"),
            getUser: vi.fn().mockName("UserSessionService.getUser"),
            getNightMode: vi.fn().mockName("UserSessionService.getNightMode")
        } as unknown as MockedObject<UserSessionService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        biitIconServiceSpy = {
            registerIcons: vi.fn().mockName("BiitIconService.registerIcons")
        } as unknown as MockedObject<BiitIconService>;
        activityServiceSpy = {
            setRoles: vi.fn().mockName("ActivityService.setRoles")
        } as unknown as MockedObject<ActivityService>;
        router = { url: '/tournaments', parseUrl: (url: string) => new DefaultUrlSerializer().parse(url) } as Router;

        loggedInServiceMock = {
            isUserLoggedIn: new BehaviorSubject<boolean>(false)
        } as LoggedInService;

        projectModeChangedServiceMock = {
            isProjectMode: new BehaviorSubject<boolean>(false)
        } as ProjectModeChangedService;

        translocoServiceSpy.getAvailableLangs.mockReturnValue(['en', 'es'] as any);
        userSessionServiceSpy.getLanguage.mockReturnValue('es');
        userSessionServiceSpy.getUser.mockReturnValue(loggedUser);
        userSessionServiceSpy.getNightMode.mockReturnValue(false);
        rbacServiceSpy.isAllowed.mockReturnValue(true);

        component = new AppComponent(translocoServiceSpy, loginServiceSpy, loggedInServiceMock, userSessionServiceSpy, rbacServiceSpy, biitIconServiceSpy, projectModeChangedServiceMock, userSessionServiceSpy, activityServiceSpy, router);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should set language from session if available', () => {
        expect(translocoServiceSpy.setActiveLang).toHaveBeenCalledWith('es');
        expect(component.selectedLanguage).toBe('es');
    });

    it('should apply the stored night mode to the document body', () => {
        userSessionServiceSpy.getNightMode.mockReturnValue(true);

        component = new AppComponent(translocoServiceSpy, loginServiceSpy, loggedInServiceMock, userSessionServiceSpy, rbacServiceSpy, biitIconServiceSpy, projectModeChangedServiceMock, userSessionServiceSpy, activityServiceSpy, router);

        expect(document.body.classList.contains('dark-mode')).toBe(true);
        document.body.classList.remove('dark-mode');
    });

    it('should register icon set on constructor', () => {
        expect(biitIconServiceSpy.registerIcons).toHaveBeenCalled();
    });

    it('should set permissions when user is available', () => {
        expect(activityServiceSpy.setRoles).toHaveBeenCalledWith(loggedUser.roles);
    });

    it('should not set permissions when user is undefined', () => {
        userSessionServiceSpy.getUser.mockReturnValue(undefined);

        component = new AppComponent(translocoServiceSpy, loginServiceSpy, loggedInServiceMock, userSessionServiceSpy, rbacServiceSpy, biitIconServiceSpy, projectModeChangedServiceMock, userSessionServiceSpy, activityServiceSpy, router);

        expect(activityServiceSpy.setRoles).not.toHaveBeenCalledWith(undefined as any);
    });

    it('should update loggedIn value when loggedInService emits', () => {
        loggedInServiceMock.isUserLoggedIn.next(true);
        expect(component.loggedIn).toBe(true);

        loggedInServiceMock.isUserLoggedIn.next(false);
        expect(component.loggedIn).toBe(false);
    });

    it('should update hideMenu when project mode changes', () => {
        projectModeChangedServiceMock.isProjectMode.next(true);
        expect(component.hideMenu).toBe(true);

        projectModeChangedServiceMock.isProjectMode.next(false);
        expect(component.hideMenu).toBe(false);
    });

    it('identifies registration routes without matching similarly named routes', () => {
        Object.defineProperty(router, 'url', { value: '/register/invitation?source=qr', configurable: true });
        expect(component.isRegistrationRoute).toBe(true);

        Object.defineProperty(router, 'url', { value: '/register-reviews', configurable: true });
        expect(component.isRegistrationRoute).toBe(false);
    });

    it('should toggle selectedRow off when same row is clicked', () => {
        component.selectedRow = 'menuA';

        component.toggleMenu('menuA');

        expect(component.selectedRow).toBe('');
    });

    it('should toggle selectedRow on when a different row is clicked', () => {
        component.selectedRow = '';

        component.toggleMenu('menuB');

        expect(component.selectedRow).toBe('menuB');
    });

    it('should choose browser language when session language is empty and language exists', () => {
        userSessionServiceSpy.getLanguage.mockReturnValue('' as any);
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en', 'fr']);

        component = new AppComponent(translocoServiceSpy, loginServiceSpy, loggedInServiceMock, userSessionServiceSpy, rbacServiceSpy, biitIconServiceSpy, projectModeChangedServiceMock, userSessionServiceSpy, activityServiceSpy, router);

        expect(translocoServiceSpy.setActiveLang).toHaveBeenCalledWith('en');
        expect(component.selectedLanguage).toBe('en');
    });

    it('should use the base language of a regional browser preference before later preferences', () => {
        userSessionServiceSpy.getLanguage.mockReturnValue('');
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-ES', 'en-US']);
        (component as any).setLanguage();
        expect(component.selectedLanguage).toBe('es');
    });

    it('should prefer an available exact regional language over its base language', () => {
        userSessionServiceSpy.getLanguage.mockReturnValue('');
        translocoServiceSpy.getAvailableLangs.mockReturnValue(['es', 'es-MX', 'en']);
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-MX']);
        (component as any).setLanguage();
        expect(component.selectedLanguage).toBe('es-MX');
    });

    it('should retain the stored language over regional browser preferences', () => {
        vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
        (component as any).setLanguage();
        expect(component.selectedLanguage).toBe('es');
    });
});
