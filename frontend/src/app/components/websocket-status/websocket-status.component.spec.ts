import type { Mock, MockedObject } from "vitest";
import { fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { LoggedInService } from '../../interceptors/logged-in.service';
import { Duel } from '../../models/duel';
import { DuelConflict } from '../../services/duel-queue.service';
import { DuelSyncService } from '../../services/duel-sync.service';
import { LoginService } from '../../services/login.service';
import { MessageService } from '../../services/message.service';
import { RxStompService, WebSocketConnectionStatus } from '../../websockets/rx-stomp.service';
import { WebSocketStatusComponent } from './websocket-status.component';

describe('WebSocketStatusComponent', () => {
    let component: WebSocketStatusComponent;
    let connectionStatus: BehaviorSubject<WebSocketConnectionStatus>;
    let sessionExpired: Subject<void>;
    let loggedIn: BehaviorSubject<boolean>;
    let online: BehaviorSubject<boolean>;
    let pendingCount: BehaviorSubject<number>;
    let conflicts: BehaviorSubject<DuelConflict[]>;
    let loginServiceSpy: MockedObject<LoginService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let routerSpy: MockedObject<Router>;
    let duelSyncService: DuelSyncService;
    let resolveConflictSpy: Mock;

    beforeEach(() => {
        connectionStatus = new BehaviorSubject<WebSocketConnectionStatus>('disconnected');
        sessionExpired = new Subject<void>();
        loggedIn = new BehaviorSubject<boolean>(true);
        online = new BehaviorSubject<boolean>(true);
        pendingCount = new BehaviorSubject<number>(0);
        conflicts = new BehaviorSubject<DuelConflict[]>([]);
        loginServiceSpy = {
            logout: vi.fn().mockName("LoginService.logout")
        } as unknown as MockedObject<LoginService>;
        messageServiceSpy = {
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        routerSpy.navigate.mockResolvedValue(true);

        const rxStompService = {
            connectionStatus$: connectionStatus.asObservable(),
            sessionExpired$: sessionExpired.asObservable()
        } as unknown as RxStompService;

        resolveConflictSpy = vi.fn().mockName('resolveConflict').mockResolvedValue(undefined);
        duelSyncService = {
            online$: online.asObservable(),
            pendingCount$: pendingCount.asObservable(),
            conflicts$: conflicts.asObservable(),
            resolveConflict: resolveConflictSpy
        } as unknown as DuelSyncService;

        component = new WebSocketStatusComponent(rxStompService, { isUserLoggedIn: loggedIn } as unknown as LoggedInService, loginServiceSpy, messageServiceSpy, routerSpy, duelSyncService);
    });

    afterEach(() => component.ngOnDestroy());

    it('shows the reconnecting warning only after the grace period', fakeAsync(() => {
        component.ngOnInit();

        expect(component.indicator).toBe('hidden');

        tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS - 1);
        expect(component.indicator).toBe('hidden');

        tick(1);
        expect(component.indicator).toBe('reconnecting');
        expect(component.indicatorKey).toBe('connectionReconnecting');
    }));

    it('confirms synchronisation after reconnecting and then hides', fakeAsync(() => {
        component.ngOnInit();
        tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS);

        connectionStatus.next('connected');
        expect(component.indicator).toBe('restored');
        expect(component.indicatorKey).toBe('connectionRestored');

        tick(WebSocketStatusComponent.RESTORED_DURATION_MS);
        expect(component.indicator).toBe('hidden');
    }));

    it('does not show the warning on the initial connection', fakeAsync(() => {
        component.ngOnInit();

        connectionStatus.next('connecting');
        connectionStatus.next('connected');
        tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS);

        expect(component.indicator).toBe('hidden');
    }));

    it('hides the indicator when the user logs out', fakeAsync(() => {
        component.ngOnInit();
        tick(WebSocketStatusComponent.RECONNECTING_DELAY_MS);
        expect(component.indicator).toBe('reconnecting');

        loggedIn.next(false);

        expect(component.indicator).toBe('hidden');
    }));

    it('shows the offline state as soon as the browser loses connectivity', () => {
        online.next(false);
        component.ngOnInit();

        expect(component.indicator).toBe('offline');
        expect(component.indicatorKey).toBe('connectionOffline');
    });

    it('shows how many updates are waiting while the sync runs', () => {
        online.next(true);
        component.ngOnInit();
        connectionStatus.next('connected');

        pendingCount.next(3);

        expect(component.indicator).toBe('syncing');
        expect(component.indicatorKey).toBe('connectionSyncing');
        expect(component.pendingCount).toBe(3);
    });

    it('shows a conflict and lets the user keep the local or the server version', () => {
        const local: Duel = new Duel();
        local.id = 7;
        const server: Duel = new Duel();
        server.id = 7;
        const conflict: DuelConflict = { duelId: 7, local, server, queuedAt: 0 };

        component.ngOnInit();
        connectionStatus.next('connected');
        conflicts.next([conflict]);

        expect(component.indicator).toBe('conflict');
        expect(component.indicatorKey).toBe('connectionConflict');

        component.keepLocal(conflict);
        component.useServer(conflict);

        expect(resolveConflictSpy).toHaveBeenCalledWith(7, 'local');
        expect(resolveConflictSpy).toHaveBeenCalledWith(7, 'server');
    });

    it('logs out and redirects once when the session expires while reconnecting', () => {
        component.ngOnInit();

        sessionExpired.next();
        sessionExpired.next();

        expect(loginServiceSpy.logout).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('userLoggedOutMessage');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/tournaments' } });
    });
});
