import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {Observable, TimeoutError, of, throwError} from 'rxjs';
import {Duel} from '../models/duel';
import {Score} from '../models/score';
import {EnvironmentService} from '../environment.service';
import {DuelQueueService} from './duel-queue.service';
import {DuelService} from './duel.service';
import {LoggerService} from './logger.service';
import {LoginService} from './login.service';
import {MessageService} from './message.service';
import {NetworkStatusService} from './network-status.service';

describe('DuelService', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let environment: jasmine.SpyObj<EnvironmentService>;
  let messages: jasmine.SpyObj<MessageService>;
  let logger: jasmine.SpyObj<LoggerService>;
  let queue: jasmine.SpyObj<DuelQueueService>;
  let networkStatus: jasmine.SpyObj<NetworkStatusService>;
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
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'put']);
    environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue('/backend');
    messages = jasmine.createSpyObj<MessageService>('MessageService', ['handleError']);
    messages.handleError.and.returnValue((): Observable<Duel> => of(buildDuel()));
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['info']);
    queue = jasmine.createSpyObj<DuelQueueService>('DuelQueueService', ['enqueue', 'remove']);
    networkStatus = jasmine.createSpyObj<NetworkStatusService>('NetworkStatusService', ['isOnline']);
    service = new DuelService(http, environment, messages, logger, {} as LoginService, queue, networkStatus);
  });

  it('sends the duel and copies the server metadata back', () => {
    networkStatus.isOnline.and.returnValue(true);
    const duel = buildDuel();
    const server = buildDuel();
    server.updatedAt = new Date('2026-01-02T00:00:00.000Z');
    server.updatedBy = 'referee';
    http.put.and.returnValue(of(server));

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
    networkStatus.isOnline.and.returnValue(true);
    http.put.and.returnValue(of(undefined as unknown as Duel));
    const duel = buildDuel();
    const previousUpdate: Date | undefined = duel.updatedAt;

    service.update(duel).subscribe();

    expect(duel.updatedAt).toBe(previousUpdate);
    expect(queue.remove).toHaveBeenCalledWith(4);
  });

  it('queues the duel when the browser is offline', () => {
    networkStatus.isOnline.and.returnValue(false);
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
    networkStatus.isOnline.and.returnValue(true);
    http.put.and.returnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({status: 0})));
    const duel = buildDuel();
    let emitted: Duel | undefined;

    service.update(duel).subscribe((value: Duel): void => {
      emitted = value;
    });

    expect(queue.enqueue).toHaveBeenCalledWith(duel);
    expect(emitted).toBe(duel);
  });

  it('queues the duel when the request times out', () => {
    networkStatus.isOnline.and.returnValue(true);
    http.put.and.returnValue(throwError((): TimeoutError => new TimeoutError()));
    const duel = buildDuel();

    service.update(duel).subscribe();

    expect(queue.enqueue).toHaveBeenCalledWith(duel);
  });

  it('reports non-network errors without losing the local scoreboard', () => {
    networkStatus.isOnline.and.returnValue(true);
    http.put.and.returnValue(throwError((): HttpErrorResponse => new HttpErrorResponse({status: 400})));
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
    http.get.and.returnValue(of(duel));

    let emitted: Duel | undefined;
    service.get(9).subscribe((value: Duel): void => {
      emitted = value;
    });

    expect(http.get).toHaveBeenCalledWith('/backend/duels/9');
    expect(emitted).toBe(duel);
    expect(logger.info).toHaveBeenCalled();
  });
});
