import {HttpClient, HttpHeaders} from '@angular/common/http';
import {of} from 'rxjs';
import {EnvironmentService} from '../environment.service';
import {RoleType} from '../models/role-type';
import {LoggerService} from './logger.service';
import {MessageService} from './message.service';
import {SystemOverloadService} from './notifications/system-overload.service';
import {RegistrationService} from './registration.service';
import {RegistrationConfiguration, RegistrationRequest, RegistrationResponse} from './models/registration.model';

describe('RegistrationService', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let environment: jasmine.SpyObj<EnvironmentService>;
  let messages: jasmine.SpyObj<MessageService>;
  let logger: jasmine.SpyObj<LoggerService>;
  let busy: SystemOverloadService;
  let service: RegistrationService;

  beforeEach(() => {
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['get', 'post']);
    (http.get as jasmine.Spy).and.returnValue(of({tournamentName: 'Cup', clubs: [], availableRoles: ['COMPETITOR']}));
    (http.post as jasmine.Spy).and.returnValue(of({name: 'Aki'}));
    environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue('/backend');
    messages = jasmine.createSpyObj<MessageService>('MessageService', ['handleError']);
    (messages.handleError as jasmine.Spy).and.returnValue(() => of(undefined));
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['info']);
    busy = {isBusy: jasmine.createSpyObj('isBusy', ['next'])} as unknown as SystemOverloadService;
    service = new RegistrationService(http, environment, messages, logger, busy);
  });

  function sentHeaders(spy: jasmine.Spy, optionsIndex: number): HttpHeaders {
    const options = spy.calls.mostRecent().args[optionsIndex] as { headers: HttpHeaders };
    return options.headers;
  }

  it('requests the public configuration with the invitation in a header', () => {
    let configuration: RegistrationConfiguration | undefined;
    service.configuration('jwt.invitation').subscribe(value => configuration = value);

    expect(http.get).toHaveBeenCalledWith('/backend/registration/public/configuration', jasmine.any(Object));
    expect(sentHeaders(http.get as jasmine.Spy, 1).get('X-Registration-Invitation')).toBe('jwt.invitation');
    expect(configuration?.tournamentName).toBe('Cup');
  });

  it('posts the public registration request with the invitation in a header', () => {
    const request: RegistrationRequest = {
      idCard: '1234', name: 'Aki', lastname: 'Takeshi', roles: [RoleType.COMPETITOR], clubId: 3
    };
    let response: RegistrationResponse | undefined;
    service.register('jwt.invitation', request).subscribe(value => response = value);

    expect(http.post).toHaveBeenCalledWith('/backend/registration/public/register', request, jasmine.any(Object));
    expect(sentHeaders(http.post as jasmine.Spy, 2).get('X-Registration-Invitation')).toBe('jwt.invitation');
    expect(response?.name).toBe('Aki');
  });

  it('keeps the invitation out of the URL and releases the busy state', () => {
    service.configuration('a b/c').subscribe();

    const url = (http.get as jasmine.Spy).calls.mostRecent().args[0] as string;
    expect(url).not.toContain('invitation');
    expect(sentHeaders(http.get as jasmine.Spy, 1).get('X-Registration-Invitation')).toBe('a b/c');
    expect(busy.isBusy.next).toHaveBeenCalledWith(false);
  });
});
