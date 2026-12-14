import type { MockedObject } from "vitest";
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, TimeoutError, of, throwError } from 'rxjs';
import { Duel } from '../models/duel';
import { Score } from '../models/score';
import { EnvironmentService } from '../environment.service';
import { DuelQueueService } from './duel-queue.service';
import { DuelService } from './duel.service';
import { LoggerService } from './logger.service';
import { LoginService } from './login.service';
import { MessageService } from './message.service';
import { NetworkStatusService } from './network-status.service';

describe('DuelService', () => {
    let http: MockedObject<HttpClient>;
    let environment: MockedObject<EnvironmentService>;
    let messages: MockedObject<MessageService>;
    let logger: MockedObject<LoggerService>;
    let queue: MockedObject<DuelQueueService>;
    let networkStatus: MockedObject<NetworkStatusService>;
    let service: DuelService;

    const buildDuel = (): Duel => {
        const duel = new Duel();
        duel.id = 4;
        duel.updatedAt = new Date('2026-01-01T10:00:00.000Z');
        duel.competitor1Score = [Score.MEN];
        duel.competitor2Score = [];
        duel.competitor1ScoreTime = [12];
        duel.competitor2ScoreTime = [];
        duel.competitor1Fault = false;
        duel.competitor2Fault = false;
        duel.finished = false;
        duel.duration = 180;
        return duel;
    };

    beforeEach(() => {
        http = {
            get: vi.fn().mockName("HttpClient.get"),
            put: vi.fn().mockName("HttpClient.put")
        } as unknown as MockedObject<HttpClient>;
        environment = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        } as unknown as MockedObject<EnvironmentService>;
        environment.getBackendUrl.mockReturnValue('/backend');
        messages = {
            handleError: vi.fn().mockName("MessageService.handleError")
        } as unknown as MockedObject<MessageService>;
        messages.handleError.mockReturnValue((): Observable<Duel> => of(buildDuel()));
        logger = {
            info: vi.fn().mockName("LoggerService.info")
        } as unknown as MockedObject<LoggerService>;
        queue = {
            enqueue: vi.fn().mockName("DuelQueueService.enqueue"),
            remove: vi.fn().mockName("DuelQueueService.remove")
        } as unknown as MockedObject<DuelQueueService>;
        networkStatus = {
            isOnline: vi.fn().mockName("NetworkStatusService.isOnline")
        } as unknown as MockedObject<NetworkStatusService>;
        service = new DuelService(http, environment, messages, logger, {} as LoginService, queue, networkStatus);
    });

    it('sends the duel and copies the server metadata back', () => {
        networkStatus.isOnline.mockReturnValue(true);
        const duel = buildDuel();
        const server = buildDuel();
        server.updatedAt = new Date('2026-01-02T00:00:00.000Z');
        server.updatedBy = 'referee';
        http.put.mockReturnValue(of(server));

        let emitted: Duel | undefined;
        service.update(duel).subscribe((value: Duel): void => {
            emitted = value;
        });

        expect(http.put).toHaveBeenCalledWith('/backend/duels', duel);
        expect(queue.enqueue).not.toHaveBeenCalled();
        expect(queue.remove).toHaveBeenCalledWith(4);
        expect(emitted?.updatedAt).toEqual(server.updatedAt);
        expect(emitted?.updatedBy).toBe('referee');
    });

    it('keeps the local scoreboard if the response has no body', () => {
        networkStatus.isOnline.mockReturnValue(true);
        http.put.mockReturnValue(of(undefined as unknown as Duel));
        const duel = buildDuel();
        const previousUpdate: Date | undefined = duel.updatedAt;

        service.update(duel).subscribe();

        expect(duel.updatedAt).toBe(previousUpdate);
        expect(queue.remove).toHaveBeenCalledWith(4);
    });

    it('queues the duel when the browser is offline', () => {
        networkStatus.isOnline.mockReturnValue(false);
        const duel = buildDuel();
        let emitted: Duel | undefined;

        service.update(duel).subscribe((value: Duel): void => {
            emitted = value;
        });

        expect(http.put).not.toHaveBeenCalled();
        expect(queue.enqueue).toHaveBeenCalledWith(duel);
        expect(emitted).toBe(duel);
    });

    it('queues the duel when the backend cannot be reached', () => {
        networkStatus.isOnline.mockReturnValue(true);
        http.put.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 0 })));
        const duel = buildDuel();
        let emitted: Duel | undefined;

        service.update(duel).subscribe((value: Duel): void => {
            emitted = value;
        });

        expect(queue.enqueue).toHaveBeenCalledWith(duel);
        expect(emitted).toBe(duel);
    });

    it('queues the duel when the request times out', () => {
        networkStatus.isOnline.mockReturnValue(true);
        http.put.mockReturnValue(throwError((): TimeoutError => new TimeoutError()));
        const duel = buildDuel();

        service.update(duel).subscribe();

        expect(queue.enqueue).toHaveBeenCalledWith(duel);
    });

    it('reports non-network errors without losing the local scoreboard', () => {
        networkStatus.isOnline.mockReturnValue(true);
        http.put.mockReturnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({ status: 400 })));
        const duel = buildDuel();
        let emitted: Duel | undefined;

        service.update(duel).subscribe((value: Duel): void => {
            emitted = value;
        });

        expect(queue.enqueue).not.toHaveBeenCalled();
        expect(messages.handleError).toHaveBeenCalledWith('updating duel');
        expect(emitted).toBe(duel);
    });

    it('reads a single duel for conflict detection', () => {
        const duel = buildDuel();
        http.get.mockReturnValue(of(duel));

        let emitted: Duel | undefined;
        service.get(9).subscribe((value: Duel): void => {
            emitted = value;
        });

        expect(http.get).toHaveBeenCalledWith('/backend/duels/9');
        expect(emitted).toBe(duel);
        expect(logger.info).toHaveBeenCalled();
    });
});
