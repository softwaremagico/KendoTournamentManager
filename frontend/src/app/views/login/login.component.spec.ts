import type { MockedObject } from "vitest";
import { of, Subject, throwError } from 'rxjs';
import { UntypedFormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LoginComponent } from './login.component';
import { LoginService } from '../../services/login.service';
import { MessageService } from '../../services/message.service';
import { LoggerService } from '../../services/logger.service';
import { InfoService } from '../../services/info.service';
import { TranslocoService } from '@jsverse/transloco';
import { EnvironmentService } from '../../environment.service';
import { UserSessionService } from '../../services/user-session.service';
import { ActivityService } from '../../services/rbac/activity.service';
import { Constants } from '../../constants';

describe('LoginComponent', () => {
    let component: LoginComponent;
    let routerSpy: MockedObject<Router>;
    let loginServiceSpy: MockedObject<LoginService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let loggerServiceSpy: MockedObject<LoggerService>;
    let infoServiceSpy: MockedObject<InfoService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let environmentServiceSpy: MockedObject<EnvironmentService>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let activityServiceSpy: MockedObject<ActivityService>;
    let activatedRouteMock: ActivatedRoute;
    let queryParams$: Subject<any>;

    const createComponent = (): void => {
        component = new LoginComponent(routerSpy, activatedRouteMock, loginServiceSpy, new UntypedFormBuilder(), messageServiceSpy, loggerServiceSpy, infoServiceSpy, translocoServiceSpy, environmentServiceSpy, userSessionServiceSpy, activityServiceSpy, translocoServiceSpy);
    };

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        loginServiceSpy = {
            login: vi.fn().mockName("LoginService.login"),
            setAuthenticatedUser: vi.fn().mockName("LoginService.setAuthenticatedUser"),
            logout: vi.fn().mockName("LoginService.logout")
        } as unknown as MockedObject<LoginService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            warningMessage: vi.fn().mockName("MessageService.warningMessage"),
            errorMessage: vi.fn().mockName("MessageService.errorMessage")
        } as unknown as MockedObject<MessageService>;
        loggerServiceSpy = {
            info: vi.fn().mockName("LoggerService.info")
        } as unknown as MockedObject<LoggerService>;
        infoServiceSpy = {
            getLatestVersion: vi.fn().mockName("InfoService.getLatestVersion")
        } as unknown as MockedObject<InfoService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate"),
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
        } as unknown as MockedObject<TranslocoService>;
        environmentServiceSpy = {
            isCheckForNewVersion: vi.fn().mockName("EnvironmentService.isCheckForNewVersion")
        } as unknown as MockedObject<EnvironmentService>;
        userSessionServiceSpy = {
            isTokenExpired: vi.fn().mockName("UserSessionService.isTokenExpired"),
            clearToken: vi.fn().mockName("UserSessionService.clearToken"),
            setUser: vi.fn().mockName("UserSessionService.setUser")
        } as unknown as MockedObject<UserSessionService>;
        activityServiceSpy = {
            clear: vi.fn().mockName("ActivityService.clear"),
            setRoles: vi.fn().mockName("ActivityService.setRoles")
        } as unknown as MockedObject<ActivityService>;

        queryParams$ = new Subject<any>();
        activatedRouteMock = {
            queryParams: queryParams$,
            snapshot: {
                queryParams: {}
            }
        } as unknown as ActivatedRoute;

        environmentServiceSpy.isCheckForNewVersion.mockReturnValue(false);
        infoServiceSpy.getLatestVersion.mockReturnValue(of('1.0.0'));
        translocoServiceSpy.selectTranslate.mockReturnValue(of('logout message'));
        translocoServiceSpy.translate.mockReturnValue('translated warning');
        userSessionServiceSpy.isTokenExpired.mockReturnValue(true);

        createComponent();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize login form with username and password controls', () => {
        expect(component.loginForm.contains('username')).toBe(true);
        expect(component.loginForm.contains('password')).toBe(true);
    });

    it('should navigate to tournaments when token is not expired', () => {
        userSessionServiceSpy.isTokenExpired.mockReturnValue(false);
        createComponent();

        component.ngOnInit();

        expect(routerSpy.navigate).toHaveBeenCalledWith([Constants.PATHS.TOURNAMENTS.ROOT]);
        expect(userSessionServiceSpy.clearToken).not.toHaveBeenCalled();
    });

    it('should clear token and stop waiting when token is expired', () => {
        userSessionServiceSpy.isTokenExpired.mockReturnValue(true);

        component.ngOnInit();

        expect(userSessionServiceSpy.clearToken).toHaveBeenCalled();
        expect((component as any).waiting).toBe(false);
    });

    it('should show warning when a newer version is available', () => {
        environmentServiceSpy.isCheckForNewVersion.mockReturnValue(true);
        infoServiceSpy.getLatestVersion.mockReturnValue(of('9.9.9'));
        createComponent();

        component.isLastVersion();

        expect(infoServiceSpy.getLatestVersion).toHaveBeenCalled();
        expect(translocoServiceSpy.translate).toHaveBeenCalledWith('newVersionAvailable', expect.objectContaining({ currentVersion: component.appVersion, newVersion: '9.9.9' }));
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('translated warning');
    });

    it('should logout and clear logout query param when logout query exists', () => {
        component.ngOnInit();

        queryParams$.next({ [Constants.PATHS.QUERY.LOGOUT]: 'true' });

        expect(loginServiceSpy.logout).toHaveBeenCalled();
        expect(activityServiceSpy.clear).toHaveBeenCalled();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('logout message');
        expect(routerSpy.navigate).toHaveBeenCalledWith([], {
            queryParams: { [Constants.PATHS.QUERY.LOGOUT]: null },
            queryParamsHandling: 'merge'
        });
    });

    it('should login and navigate to returnUrl when provided', () => {
        (activatedRouteMock.snapshot as any).queryParams = { returnUrl: '/secure' };
        const authenticatedUser = { roles: ['admin'], username: 'john' } as any;
        loginServiceSpy.login.mockReturnValue(of(authenticatedUser));
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockReturnValue(undefined);

        component.loginForm.controls['username'].setValue('john@doe.com');
        component.login({ username: 'john@doe.com', password: 'Pass1234' } as any);

        expect(loginServiceSpy.login).toHaveBeenCalledTimes(1);

        expect(loginServiceSpy.login).toHaveBeenCalledWith('john@doe.com', 'Pass1234');
        expect(loginServiceSpy.setAuthenticatedUser).toHaveBeenCalled();
        expect(activityServiceSpy.setRoles).toHaveBeenCalledWith(authenticatedUser.roles);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/secure']);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('userLoggedInMessage');
        expect(userSessionServiceSpy.setUser).toHaveBeenCalled();
        expect(setItem).toHaveBeenCalledWith('username', 'john@doe.com');
        expect((component as any).waiting).toBe(false);
    });

    it('should login and navigate to tournaments root when returnUrl is missing', () => {
        const authenticatedUser = { roles: ['viewer'], username: 'john' } as any;
        loginServiceSpy.login.mockReturnValue(of(authenticatedUser));

        component.login({ username: 'john@doe.com', password: 'Pass1234' } as any);

        expect(routerSpy.navigate).toHaveBeenCalledWith([Constants.PATHS.TOURNAMENTS.ROOT]);
    });

    it('should show denied user error on 401', () => {
        loginServiceSpy.login.mockReturnValue(throwError(() => ({ status: 401 })));

        component.login({ username: 'john@doe.com', password: 'Pass1234' } as any);

        expect(loggerServiceSpy.info).toHaveBeenCalled();
        expect(messageServiceSpy.errorMessage).toHaveBeenCalledWith('deniedUserError');
        expect((component as any).waiting).toBe(false);
    });

    it('should show blocked user warning on 423', () => {
        loginServiceSpy.login.mockReturnValue(throwError(() => ({ status: 423 })));

        component.login({ username: 'john@doe.com', password: 'Pass1234' } as any);

        expect(loggerServiceSpy.info).toHaveBeenCalled();
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('blockedUserError');
    });

    it('should show backend error on unknown status', () => {
        loginServiceSpy.login.mockReturnValue(throwError(() => ({ status: 500 })));

        component.login({ username: 'john@doe.com', password: 'Pass1234' } as any);

        expect(messageServiceSpy.errorMessage).toHaveBeenCalledWith('backendError');
    });
});
