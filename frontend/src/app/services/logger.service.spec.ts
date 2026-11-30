import {HttpClient} from '@angular/common/http';
import {of} from 'rxjs';
import {EnvironmentService} from '../environment.service';
import {LoginService} from './login.service';
import {LoggerService} from './logger.service';

describe('LoggerService', () => {
  let http: jasmine.SpyObj<HttpClient>;
  let environment: jasmine.SpyObj<EnvironmentService>;
  let login: jasmine.SpyObj<LoginService>;
  let service: LoggerService;

  beforeEach(() => {
    http = jasmine.createSpyObj<HttpClient>('HttpClient', ['post']);
    (http.post as jasmine.Spy).and.returnValue(of(undefined));
    environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue('/backend');
    login = jasmine.createSpyObj<LoginService>('LoginService', ['getJwtValue']);
    service = new LoggerService(http, environment, login);
  });

  it('does not send telemetry without an authenticated session', () => {
    login.getJwtValue.and.returnValue(null);

    service.info('anonymous event');

    expect(http.post).not.toHaveBeenCalled();
  });

  it('sends telemetry for an authenticated session', () => {
    login.getJwtValue.and.returnValue('jwt');

    service.warning('authenticated event');

    expect(http.post).toHaveBeenCalledWith('/backend/logger/warning', jasmine.objectContaining({message: 'authenticated event'}));
  });
});
