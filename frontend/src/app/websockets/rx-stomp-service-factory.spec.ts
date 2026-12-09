import {UserSessionService} from '../services/user-session.service';
import {RxStompService} from './rx-stomp.service';

describe('rxStompServiceFactory', () => {
  let factory: (session: UserSessionService) => RxStompService;
  let configure: jasmine.Spy;
  let activate: jasmine.Spy;

  beforeAll(async () => {
    // The STOMP configuration reads the runtime `__config` global, which the
    // production index.html defines. Provide it before loading the module.
    Object.defineProperty(globalThis, '__config', {configurable: true, value: {websocketsUrl: 'ws://localhost/ws'}});
    factory = (await import('./rx-stomp-service-factory')).rxStompServiceFactory;
    const config = await import('./frontend-rx-stomp.config');
    config.frontendRxStompConfig.debug?.('coverage');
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
});
