import type { MockedObject } from "vitest";
import { of, Subject } from 'rxjs';
import { ElementRef, Renderer2 } from '@angular/core';
import { ContextMenuService } from '@perfectmemory/ngx-contextmenu';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { OverlayContainer } from '@angular/cdk/overlay';
import { ActivityService } from '../../../services/rbac/activity.service';
import { UserSessionService } from '../../../services/user-session.service';
import { DarkModeService } from '../../../services/notifications/dark-mode.service';
import { RbacService } from '../../../services/rbac/rbac.service';
import { NavbarComponent } from './navbar.component';
import { TenantService } from '../../../services/tenant.service';
import { LoginService } from '../../../services/login.service';
import { InfoService } from '../../../services/info.service';
import { MessageService } from '../../../services/message.service';
import { ChangeDetectorRef } from '@angular/core';

describe('NavbarComponent', () => {
    let component: NavbarComponent;
    let routerSpy: MockedObject<Router>;
    let contextMenuServiceSpy: MockedObject<ContextMenuService<void>>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let activityServiceSpy: MockedObject<ActivityService>;
    let overlayContainerSpy: MockedObject<OverlayContainer>;
    let rendererSpy: MockedObject<Renderer2>;
    let darkModeServiceMock: DarkModeService;
    let rbacServiceSpy: MockedObject<RbacService>;
    let tenantServiceSpy: MockedObject<TenantService>;
    let loginServiceSpy: MockedObject<LoginService>;
    let infoServiceSpy: MockedObject<InfoService>;
    let messageServiceSpy: MockedObject<MessageService>;

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        contextMenuServiceSpy = {
            show: vi.fn().mockName("ContextMenuService.show")
        } as unknown as MockedObject<ContextMenuService<void>>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
        } as unknown as MockedObject<TranslocoService>;
        userSessionServiceSpy = {
            getNightMode: vi.fn().mockName("UserSessionService.getNightMode"),
            enableNightMode: vi.fn().mockName("UserSessionService.enableNightMode"),
            disableNightMode: vi.fn().mockName("UserSessionService.disableNightMode"),
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        activityServiceSpy = {
            isAllowed: vi.fn().mockName("ActivityService.isAllowed")
        } as unknown as MockedObject<ActivityService>;
        overlayContainerSpy = {
            getContainerElement: vi.fn().mockName("OverlayContainer.getContainerElement")
        } as unknown as MockedObject<OverlayContainer>;
        rendererSpy = {
            addClass: vi.fn().mockName("Renderer2.addClass"),
            removeClass: vi.fn().mockName("Renderer2.removeClass")
        } as unknown as MockedObject<Renderer2>;
        darkModeServiceMock = {
            darkModeSwitched: new Subject<boolean>()
        } as DarkModeService;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        tenantServiceSpy = {
            getAvailable: vi.fn().mockName("TenantService.getAvailable")
        } as unknown as MockedObject<TenantService>;
        loginServiceSpy = {
            getTenantId: vi.fn().mockName("LoginService.getTenantId"),
            selectTenant: vi.fn().mockName("LoginService.selectTenant"),
            setAuthenticatedUser: vi.fn().mockName("LoginService.setAuthenticatedUser")
        } as unknown as MockedObject<LoginService>;
        infoServiceSpy = {
            getAppConfig: vi.fn().mockName("InfoService.getAppConfig")
        } as unknown as MockedObject<InfoService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage")
        } as unknown as MockedObject<MessageService>;

        userSessionServiceSpy.getNightMode.mockReturnValue(false);
        userSessionServiceSpy.getUser.mockReturnValue({ email: 'john@doe.com' } as any);
        activityServiceSpy.isAllowed.mockReturnValue(true);
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated-title'));
        tenantServiceSpy.getAvailable.mockReturnValue(of([]));
        loginServiceSpy.getTenantId.mockReturnValue(1);
        infoServiceSpy.getAppConfig.mockReturnValue(of({ tenancyEnabled: true }));

        const classListMock = {
            add: vi.fn().mockName('add'),
            remove: vi.fn().mockName('remove')
        };
        overlayContainerSpy.getContainerElement.mockReturnValue({ classList: classListMock } as any);

        component = new NavbarComponent(routerSpy, contextMenuServiceSpy, translocoServiceSpy, userSessionServiceSpy, activityServiceSpy, userSessionServiceSpy, overlayContainerSpy, rendererSpy, darkModeServiceMock, infoServiceSpy, rbacServiceSpy, tenantServiceSpy, loginServiceSpy, messageServiceSpy, {
            detectChanges: vi.fn().mockName("ChangeDetectorRef.detectChanges")
        } as unknown as ChangeDetectorRef);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize nightModeEnabled from user session in constructor', () => {
        expect(userSessionServiceSpy.getNightMode).toHaveBeenCalled();
        expect(component.nightModeEnabled).toBe(false);
    });

    it('should initialize user and routes on ngOnInit', () => {
        component.ngOnInit();

        expect(component.user).toEqual({ email: 'john@doe.com' } as any);
        expect(component.routes).toHaveLength(4);
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalled();
    });

    it('should set dark mode class when night mode is disabled on init', () => {
        component.nightModeEnabled = false;

        component.ngOnInit();

        const classList = (vi.mocked(overlayContainerSpy.getContainerElement).mock.results.at(-1)?.value).classList;
        expect(component.className).toBe('');
        expect(classList.remove).toHaveBeenCalledWith('dark-mode');
        expect(rendererSpy.removeClass).toHaveBeenCalledWith(document.body, 'dark-mode');
    });

    it('should show context menu and prevent event propagation on onContextMenu', () => {
        component.contextMenu = {} as any;
        component.navUser = {
            nativeElement: {
                offsetLeft: 100,
                offsetWidth: 20,
                offsetHeight: 40
            }
        } as ElementRef;
        const event = {
            preventDefault: vi.fn().mockName('preventDefault'),
            stopPropagation: vi.fn().mockName('stopPropagation')
        } as unknown as Event;

        (component as any).onContextMenu(event);

        expect(contextMenuServiceSpy.show).toHaveBeenCalled();
        expect(event.preventDefault).toHaveBeenCalled();
        expect(event.stopPropagation).toHaveBeenCalled();
    });

    it('should open wiki page in new tab', () => {
        vi.spyOn(window, 'open').mockReturnValue(null);

        component.openWiki();

        expect(window.open).toHaveBeenCalledTimes(1);

        expect(window.open).toHaveBeenCalledWith('https://github.com/softwaremagico/KendoTournamentManager/wiki', '_blank', 'noopener');
    });

    it('should open about page in new tab', () => {
        vi.spyOn(window, 'open').mockReturnValue(null);

        component.openAbout();

        expect(window.open).toHaveBeenCalledTimes(1);

        expect(window.open).toHaveBeenCalledWith('https://github.com/softwaremagico/KendoTournamentManager', '_blank', 'noopener');
    });

    it('should switch dark mode on and notify services', () => {
        const darkModeNextSpy = vi.spyOn(darkModeServiceMock.darkModeSwitched, 'next').mockReturnValue(undefined);
        component.nightModeEnabled = false;

        component.switchDarkMode();

        const classList = (vi.mocked(overlayContainerSpy.getContainerElement).mock.results.at(-1)?.value).classList;
        expect(component.nightModeEnabled).toBe(true);
        expect(userSessionServiceSpy.enableNightMode).toHaveBeenCalled();
        expect(darkModeNextSpy).toHaveBeenCalledTimes(1);
        expect(darkModeNextSpy).toHaveBeenCalledWith(true);
        expect(component.className).toBe('dark-mode');
        expect(classList.add).toHaveBeenCalledWith('dark-mode');
        expect(rendererSpy.addClass).toHaveBeenCalledWith(document.body, 'dark-mode');
    });

    it('should switch dark mode off and notify services', () => {
        const darkModeNextSpy = vi.spyOn(darkModeServiceMock.darkModeSwitched, 'next').mockReturnValue(undefined);
        component.nightModeEnabled = true;

        component.switchDarkMode();

        const classList = (vi.mocked(overlayContainerSpy.getContainerElement).mock.results.at(-1)?.value).classList;
        expect(component.nightModeEnabled).toBe(false);
        expect(userSessionServiceSpy.disableNightMode).toHaveBeenCalled();
        expect(darkModeNextSpy).toHaveBeenCalledTimes(1);
        expect(darkModeNextSpy).toHaveBeenCalledWith(false);
        expect(component.className).toBe('');
        expect(classList.remove).toHaveBeenCalledWith('dark-mode');
        expect(rendererSpy.removeClass).toHaveBeenCalledWith(document.body, 'dark-mode');
    });
});
