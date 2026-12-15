import type { Mock, MockedObject } from "vitest";
import { HttpErrorResponse } from '@angular/common/http';
import { fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { LoggedInService } from '../interceptors/logged-in.service';
import { Duel } from '../models/duel';
import { Score } from '../models/score';
import { RxStompService } from '../websockets/rx-stomp.service';
import { DuelConflict, DuelQueueEntry, DuelQueueService } from './duel-queue.service';
import { DuelService } from './duel.service';
import { DuelSyncService } from './duel-sync.service';
import { MessageService } from './message.service';
import { NetworkStatusService } from './network-status.service';

describe('DuelSyncService', () => {
    const baseDate = new Date('2026-01-01T10:00:00.000Z');

    let online: BehaviorSubject<boolean>;
    let reconnected: Subject<void>;
    let loggedIn: BehaviorSubject<boolean>;
    let pending: BehaviorSubject<number>;
    let conflictSubject: BehaviorSubject<DuelConflict[]>;
    let queue: MockedObject<DuelQueueService>;
    let duelService: MockedObject<DuelService>;
    let networkStatus: MockedObject<NetworkStatusService>;
    let messageService: MockedObject<MessageService>;
    let service: DuelSyncService;

    const buildDuel = (scores: Score[] = [Score.MEN]): Duel => {
        const duel = new Duel();
        duel.id = 1;
        duel.updatedAt = new Date(baseDate.getTime());
        duel.competitor1Score = [...scores];
        duel.competitor2Score = [];
        duel.competitor1ScoreTime = scores.map((_score: Score, index: number): number => index * 10);
        duel.competitor2ScoreTime = [];
        duel.competitor1Fault = false;
        duel.competitor2Fault = false;
        duel.finished = false;
        duel.duration = 180;
        return duel;
    };

    const entry = (scores: Score[] = [Score.MEN, Score.KOTE]): DuelQueueEntry => ({
        duelId: 1,
        duel: buildDuel(scores),
        baseUpdatedAt: baseDate.getTime(),
        queuedAt: 1
    });

    const conflict = (): DuelConflict => ({
        duelId: 1,
        local: buildDuel([Score.MEN, Score.KOTE]),
        server: buildDuel([Score.MEN, Score.TSUKI]),
        queuedAt: 1
    });

    beforeEach(() => {
        online = new BehaviorSubject<boolean>(true);
        reconnected = new Subject<void>();
        loggedIn = new BehaviorSubject<boolean>(false);
        pending = new BehaviorSubject<number>(0);
        conflictSubject = new BehaviorSubject<DuelConflict[]>([]);

        queue = {
            pending: vi.fn().mockName("DuelQueueService.pending"),
            pendingCount: vi.fn().mockName("DuelQueueService.pendingCount"),
            remove: vi.fn().mockName("DuelQueueService.remove"),
            markConflict: vi.fn().mockName("DuelQueueService.markConflict"),
            getConflicts: vi.fn().mockName("DuelQueueService.getConflicts"),
            removeConflict: vi.fn().mockName("DuelQueueService.removeConflict"),
            enqueue: vi.fn().mockName("DuelQueueService.enqueue")
        } as unknown as MockedObject<DuelQueueService>;
        queue.pending.mockReturnValue([]);
        queue.getConflicts.mockReturnValue([]);
        Object.defineProperty(queue, 'pendingCount$', { value: pending.asObservable() });
        Object.defineProperty(queue, 'conflicts$', { value: conflictSubject.asObservable() });

        duelService = {
            get: vi.fn().mockName("DuelService.get"),
            push: vi.fn().mockName("DuelService.push")
        } as unknown as MockedObject<DuelService>;
        networkStatus = {
            isOnline: vi.fn().mockName("NetworkStatusService.isOnline")
        } as unknown as MockedObject<NetworkStatusService>;
        networkStatus.isOnline.mockReturnValue(true);
        Object.defineProperty(networkStatus, 'online$', { value: online.asObservable() });
        messageService = {
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;

        service = new DuelSyncService(duelService, queue, networkStatus, messageService, { reconnected$: reconnected.asObservable() } as unknown as RxStompService, { isUserLoggedIn: loggedIn } as unknown as LoggedInService);
    });

    afterEach(() => service.ngOnDestroy());

    it('starts synchronizing an existing queue when already logged in', async () => {
        service.ngOnDestroy();
        const pendingEntry: DuelQueueEntry = entry();
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(of(buildDuel([Score.MEN])));
        duelService.push.mockReturnValue(of(pendingEntry.duel));
        loggedIn.next(true);

        service = new DuelSyncService(duelService, queue, networkStatus, messageService, { reconnected$: reconnected.asObservable() } as unknown as RxStompService, { isUserLoggedIn: loggedIn } as unknown as LoggedInService);
        await service.flush();

        expect(duelService.push).toHaveBeenCalledWith(pendingEntry.duel);
        expect(queue.remove).toHaveBeenCalledWith(1);
    });

    it('pushes a queued duel when the server still holds the base version', async () => {
        const pendingEntry: DuelQueueEntry = entry([Score.MEN, Score.KOTE]);
        const server: Duel = buildDuel([Score.MEN]);
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(of(server));
        duelService.push.mockReturnValue(of(pendingEntry.duel));

        loggedIn.next(true);
        await service.flush();

        expect(duelService.get).toHaveBeenCalledWith(1);
        expect(duelService.push).toHaveBeenCalledWith(pendingEntry.duel);
        expect(queue.remove).toHaveBeenCalledWith(1);
        expect(queue.markConflict).not.toHaveBeenCalled();
    });

    it('treats an already applied update as done without writing again', async () => {
        const pendingEntry: DuelQueueEntry = entry([Score.MEN, Score.KOTE]);
        const server: Duel = buildDuel([Score.MEN, Score.KOTE]);
        server.updatedAt = new Date('2026-01-02T00:00:00.000Z');
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(of(server));

        loggedIn.next(true);
        await service.flush();

        expect(duelService.push).not.toHaveBeenCalled();
        expect(queue.remove).toHaveBeenCalledWith(1);
    });

    it('reports a conflict instead of overwriting newer server data', async () => {
        const pendingEntry: DuelQueueEntry = entry([Score.MEN, Score.KOTE]);
        const server: Duel = buildDuel([Score.MEN, Score.TSUKI]);
        server.updatedAt = new Date('2026-01-02T00:00:00.000Z');
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(of(server));

        loggedIn.next(true);
        await service.flush();

        expect(queue.markConflict).toHaveBeenCalledWith(pendingEntry, server);
        expect(duelService.push).not.toHaveBeenCalled();
        expect(messageService.warningMessage).toHaveBeenCalledWith('offlineConflictDetected');
    });

    it('keeps the entry queued when the server cannot be reached', async () => {
        const pendingEntry: DuelQueueEntry = entry();
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 0 })));

        loggedIn.next(true);
        await service.flush();

        expect(queue.remove).not.toHaveBeenCalled();
        expect(queue.markConflict).not.toHaveBeenCalled();
        expect(messageService.warningMessage).not.toHaveBeenCalled();
    });

    it('stops retrying when the session is rejected', async () => {
        const pendingEntry: DuelQueueEntry = entry();
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 401 })));

        loggedIn.next(true);
        await service.flush();

        expect(queue.remove).not.toHaveBeenCalled();
        expect(messageService.warningMessage).not.toHaveBeenCalled();
    });

    it('warns on a validation error that cannot be retried', async () => {
        const pendingEntry: DuelQueueEntry = entry();
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 400 })));

        loggedIn.next(true);
        await service.flush();

        expect(messageService.warningMessage).toHaveBeenCalledWith('offlineSyncFailed');
    });

    it('marks a conflict when the write fails with a validation error', async () => {
        const pendingEntry: DuelQueueEntry = entry([Score.MEN, Score.KOTE]);
        const server: Duel = buildDuel([Score.MEN]);
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(of(server));
        duelService.push.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 400 })));

        loggedIn.next(true);
        await service.flush();

        expect(queue.markConflict).toHaveBeenCalledWith(pendingEntry, server);
    });

    it('keeps the entry queued when the write cannot reach the server', async () => {
        const pendingEntry: DuelQueueEntry = entry([Score.MEN, Score.KOTE]);
        const server: Duel = buildDuel([Score.MEN]);
        queue.pending.mockReturnValue([pendingEntry]);
        duelService.get.mockReturnValue(of(server));
        duelService.push.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 503 })));

        loggedIn.next(true);
        await service.flush();

        expect(queue.remove).not.toHaveBeenCalled();
        expect(queue.markConflict).not.toHaveBeenCalled();
    });

    it('discards the local version when the user chooses the server one', async () => {
        queue.getConflicts.mockReturnValue([conflict()]);

        await service.resolveConflict(1, 'server');

        expect(queue.removeConflict).toHaveBeenCalledWith(1);
        expect(duelService.push).not.toHaveBeenCalled();
    });

    it('pushes the local version when the server is reachable', async () => {
        const current: DuelConflict = conflict();
        queue.getConflicts.mockReturnValue([current]);
        duelService.push.mockReturnValue(of(current.local));

        await service.resolveConflict(1, 'local');

        expect(duelService.push).toHaveBeenCalledWith(current.local);
        expect(queue.removeConflict).toHaveBeenCalledWith(1);
    });

    it('re-queues the local version when the device is offline', async () => {
        const current: DuelConflict = conflict();
        queue.getConflicts.mockReturnValue([current]);
        networkStatus.isOnline.mockReturnValue(false);

        await service.resolveConflict(1, 'local');

        expect(queue.enqueue).toHaveBeenCalledWith(current.local, current.server.updatedAt?.getTime());
        expect(queue.removeConflict).toHaveBeenCalledWith(1);
    });

    it('re-queues the local version when the push cannot reach the server', async () => {
        const current: DuelConflict = conflict();
        queue.getConflicts.mockReturnValue([current]);
        duelService.push.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 0 })));

        await service.resolveConflict(1, 'local');

        expect(queue.enqueue).toHaveBeenCalled();
        expect(queue.removeConflict).toHaveBeenCalledWith(1);
    });

    it('keeps the conflict when the local version is rejected', async () => {
        const current: DuelConflict = conflict();
        queue.getConflicts.mockReturnValue([current]);
        duelService.push.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 400 })));

        await service.resolveConflict(1, 'local');

        expect(queue.removeConflict).not.toHaveBeenCalled();
        expect(messageService.warningMessage).toHaveBeenCalledWith('offlineSyncFailed');
    });

    it('ignores an unknown conflict', async () => {
        await service.resolveConflict(99, 'local');
        expect(duelService.push).not.toHaveBeenCalled();
        expect(queue.removeConflict).not.toHaveBeenCalled();
    });

    it('flushes on login, connectivity and socket reconnection', () => {
        vi.spyOn(service, 'flush').mockResolvedValue();

        loggedIn.next(true);
        online.next(true);
        reconnected.next();

        expect(service.flush).toHaveBeenCalledTimes(3);
    });

    it('mirrors queue conflicts and schedules a retry while actions remain', () => {
        const flushSpy: Mock = vi.spyOn(service, 'flush').mockResolvedValue();
        const conflicts: DuelConflict[][] = [];
        service.conflicts$.subscribe((value: DuelConflict[]): void => {
            conflicts.push(value);
        });

        loggedIn.next(true);
        conflictSubject.next([conflict()]);

        expect(conflicts[conflicts.length - 1]).toHaveLength(1);
        expect(flushSpy).toHaveBeenCalled();
    });

    it('retries after the delay while actions remain queued, and cancels it when empty', fakeAsync(() => {
        const flushSpy: Mock = vi.spyOn(service, 'flush').mockResolvedValue();

        loggedIn.next(true);
        pending.next(1);
        expect(flushSpy).toHaveBeenCalledTimes(1);

        tick(DuelSyncService.RETRY_DELAY_MS);
        expect(flushSpy).toHaveBeenCalledTimes(2);

        pending.next(1);
        pending.next(0);
        tick(DuelSyncService.RETRY_DELAY_MS);
        expect(flushSpy).toHaveBeenCalledTimes(2);
    }));

    it('stops listening after destroy', () => {
        service.ngOnDestroy();
        const flushSpy: Mock = vi.spyOn(service, 'flush').mockResolvedValue();

        reconnected.next();
        loggedIn.next(true);

        expect(flushSpy).not.toHaveBeenCalled();
    });
});
