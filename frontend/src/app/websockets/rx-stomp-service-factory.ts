import {RxStompService} from './rx-stomp.service';
import {frontendRxStompConfig} from './frontend-rx-stomp.config';
import {UserSessionService} from '../services/user-session.service';

export function rxStompServiceFactory(sessionService: UserSessionService): RxStompService {
  const rxStomp: RxStompService = new RxStompService();
  rxStomp.configure({
    ...frontendRxStompConfig,
    beforeConnect: (): void => {
      // Automatic reconnection must not outlive the session. Otherwise the client
      // would keep retrying forever against a backend that rejects the cookie.
      if (sessionService.isTokenExpired()) {
        rxStomp.stopForExpiredSession();
      }
    }
  });
  if (!sessionService.isTokenExpired()) {
    rxStomp.activate();
  }
  return rxStomp;
}
