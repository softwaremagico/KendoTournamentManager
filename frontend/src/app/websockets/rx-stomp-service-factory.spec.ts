import {ReconnectionTimeMode, RxStompConfig} from '@stomp/rx-stomp';
import {UserSessionService} from '../services/user-session.service';
import {RxStompService} from './rx-stomp.service';

describe('rxStompServiceFactory', () => {
  let factory: (session: UserSessionService) => RxStompService;
  let configure: jasmine.Spy;
  let activate: jasmine.Spy;
  let stompConfig: RxStompConfig;

  beforeAll(async () => {
    // The STOMP configuration reads the runtime `__config` global, which the
    // production index.html defines. Provide it before loading the module.
    Object.defineProperty(globalThis, '__config', {configurable: true, value: {websocketsUrl: 'ws://localhost/ws'}});
    factory = (await import('./rx-stomp-service-factory')).rxStompServiceFactory;
    const config = await import('./frontend-rx-stomp.config');
    stompConfig = config.frontendRxStompConfig;
    stompConfig.debug?.('coverage');
  });

  afterAll(() => {
    delete (globalThis as { __config?: unknown }).__config;
  });

  beforeEach(() => {
    configure = spyOn(RxStompService.prototype, 'configure');
    activate = spyOn(RxStompService.prototype, 'activate');
  });

  it('activates the client when the session is still valid', () => {
    const session = {isTokenExpired: (): boolean => false} as UserSessionService;

    const client: RxStompService = factory(session);

    expect(client).toEqual(jasmine.any(RxStompService));
    expect(configure).toHaveBeenCalled();
    expect(activate).toHaveBeenCalled();
  });

  it('keeps the client inactive when the session is expired', () => {
    const session = {isTokenExpired: (): boolean => true} as UserSessionService;

    factory(session);

    expect(configure).toHaveBeenCalled();
    expect(activate).not.toHaveBeenCalled();
  });

  it('stops reconnecting when the session expires while the socket is down', () => {
    const session = {isTokenExpired: (): boolean => true} as UserSessionService;
    const stopSpy = spyOn(RxStompService.prototype, 'stopForExpiredSession');

    factory(session);
    const passedConfig = configure.calls.mostRecent().args[0] as RxStompConfig;
    passedConfig.beforeConnect?.({} as RxStompService);

    expect(stopSpy).toHaveBeenCalledTimes(1);
  });

  it('reconnects with bounded exponential backoff and heartbeats', () => {
    expect(stompConfig.reconnectTimeMode).toBe(ReconnectionTimeMode.EXPONENTIAL);
    expect(stompConfig.reconnectDelay).toBe(500);
    expect(stompConfig.maxReconnectDelay).toBe(15000);
    expect(stompConfig.heartbeatIncoming).toBe(20000);
    expect(stompConfig.heartbeatOutgoing).toBe(20000);
    expect(stompConfig.connectionTimeout).toBe(10000);
  });
});
