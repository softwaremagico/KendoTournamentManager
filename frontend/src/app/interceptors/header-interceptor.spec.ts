import {HttpHandler, HttpHeaders, HttpRequest} from '@angular/common/http';
import {of} from 'rxjs';
import {HeaderInterceptor} from './header-interceptor';
import {LoginService} from '../services/login.service';
import {EnvironmentService} from '../environment.service';

describe('HeaderInterceptor', () => {
  let login: jasmine.SpyObj<LoginService>;
  let environment: jasmine.SpyObj<EnvironmentService>;
  let handler: jasmine.SpyObj<HttpHandler>;
  let interceptor: HeaderInterceptor;

  beforeEach(() => {
    login = jasmine.createSpyObj<LoginService>('LoginService', ['getJwtValue']);
    environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue('https://api.example.test/kendo-tournament-backend/');
    handler = jasmine.createSpyObj<HttpHandler>('HttpHandler', ['handle']);
    handler.handle.and.returnValue(of());
    interceptor = new HeaderInterceptor(login, environment);
    localStorage.setItem('session', 'session-value');
  });

  afterEach(() => localStorage.removeItem('session'));

  it('omits Authorization for backend requests without a JWT', () => {
    login.getJwtValue.and.returnValue(null);
    interceptor.intercept(new HttpRequest('GET', 'https://api.example.test/kendo-tournament-backend/login'), handler);
    const request = handler.handle.calls.mostRecent().args[0];
    expect(request.headers.has('Authorization')).toBeFalse();
    expect(request.headers.get('X-Session')).toBe('session-value');
  });

  it('replaces stale Authorization on the configured backend', () => {
    login.getJwtValue.and.returnValue('current-token');
    const request = new HttpRequest('GET', 'https://api.example.test/kendo-tournament-backend/tournaments',
      {headers: new HttpHeaders({Authorization: 'Bearer old-token'})});
    interceptor.intercept(request, handler);
    const forwarded = handler.handle.calls.mostRecent().args[0];
    expect(forwarded.headers.getAll('Authorization')).toEqual(['Bearer current-token']);
    expect(forwarded.headers.get('X-Session')).toBe('session-value');
  });

  it('does not add credentials to other origins or paths', () => {
    login.getJwtValue.and.returnValue('current-token');
    const urls = [
      'https://evil.example.test/kendo-tournament-backend/tournaments',
      'https://api.example.test.evil.example/kendo-tournament-backend/tournaments',
      'http://api.example.test/kendo-tournament-backend/tournaments',
      'https://api.example.test:8443/kendo-tournament-backend/tournaments',
      'https://api.example.test/kendo-tournament-backend-evil/tournaments',
      'https://api.example.test/kendo-tournament-backend/../assets/config.json',
      'https://api.example.test/assets/config.json',
      '/assets/i18n/en.json'
    ];
    for (const url of urls) {
      interceptor.intercept(new HttpRequest('GET', url), handler);
      const request = handler.handle.calls.mostRecent().args[0];
      expect(request.headers.has('Authorization')).withContext(url).toBeFalse();
      expect(request.headers.has('X-Session')).withContext(url).toBeFalse();
    }
    expect(login.getJwtValue).not.toHaveBeenCalled();
  });

  it('supports a relative backend URL and rejects invalid configuration', () => {
    login.getJwtValue.and.returnValue('current-token');
    environment.getBackendUrl.and.returnValue('/api');
    interceptor.intercept(new HttpRequest('GET', '/api/roles'), handler);
    expect(handler.handle.calls.mostRecent().args[0].headers.get('Authorization')).toBe('Bearer current-token');
    environment.getBackendUrl.and.returnValue('http://[');
    interceptor.intercept(new HttpRequest('GET', '/api/roles'), handler);
    expect(handler.handle.calls.mostRecent().args[0].headers.has('Authorization')).toBeFalse();
    environment.getBackendUrl.and.returnValue('');
    interceptor.intercept(new HttpRequest('GET', '/api/roles'), handler);
    expect(handler.handle.calls.mostRecent().args[0].headers.has('Authorization')).toBeFalse();
  });

  it('does not replace explicitly supplied credentials for other services', () => {
    login.getJwtValue.and.returnValue('current-token');
    const request = new HttpRequest('GET', 'https://other.example.test/data', {
      headers: new HttpHeaders({Authorization: 'Bearer third-party-token'})
    });
    interceptor.intercept(request, handler);
    expect(handler.handle.calls.mostRecent().args[0].headers.get('Authorization')).toBe('Bearer third-party-token');
    expect(login.getJwtValue).not.toHaveBeenCalled();
  });
});
