import {HttpHandler, HttpHeaders, HttpRequest} from '@angular/common/http';
import {of} from 'rxjs';
import {HeaderInterceptor} from './header-interceptor';
import {EnvironmentService} from '../environment.service';
import {CookieService} from 'ngx-cookie-service';

describe('HeaderInterceptor', () => {
  const backendUrl: string = 'https://api.example.test/kendo-tournament-backend/';
  let environment: jasmine.SpyObj<EnvironmentService>;
  let cookies: jasmine.SpyObj<CookieService>;
  let handler: jasmine.SpyObj<HttpHandler>;

  function createInterceptor(): HeaderInterceptor {
    return new HeaderInterceptor(environment, cookies);
  }

  beforeEach(() => {
    environment = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environment.getBackendUrl.and.returnValue(backendUrl);
    cookies = jasmine.createSpyObj<CookieService>('CookieService', ['get']);
    cookies.get.and.returnValue('');
    handler = jasmine.createSpyObj<HttpHandler>('HttpHandler', ['handle']);
    handler.handle.and.returnValue(of());
    localStorage.removeItem('session');
  });

  afterEach(() => localStorage.removeItem('session'));

  it('leaves requests outside the configured backend untouched', () => {
    createInterceptor().intercept(new HttpRequest('GET', 'https://external.example/data'), handler);

    const request = handler.handle.calls.mostRecent().args[0];
    expect(request.withCredentials).toBeFalse();
    expect(request.headers.has('X-Kendo-Auth-Mode')).toBeFalse();
    expect(cookies.get).not.toHaveBeenCalled();
  });

  it('never sends an Authorization header and enables credentialed cookie requests', () => {
    localStorage.setItem('session', 'session-id');
    const request = new HttpRequest('POST', `${backendUrl}tournaments`, {},
      {headers: new HttpHeaders({Authorization: 'Bearer leaked-token'})});

    createInterceptor().intercept(request, handler);

    const sent = handler.handle.calls.mostRecent().args[0];
    expect(sent.headers.has('Authorization')).toBeFalse();
    expect(sent.headers.get('X-Kendo-Auth-Mode')).toBe('cookie');
    expect(sent.headers.get('X-Session')).toBe('session-id');
    expect(sent.withCredentials).toBeTrue();
  });

  it('echoes the CSRF cookie in the configured header', () => {
    cookies.get.and.returnValue('csrf-token');

    createInterceptor().intercept(new HttpRequest('DELETE', `${backendUrl}tournaments/1`), handler);

    const sent = handler.handle.calls.mostRecent().args[0];
    expect(cookies.get).toHaveBeenCalledWith('XSRF-TOKEN');
    expect(sent.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
  });

  it('omits the CSRF header when the cookie is not present yet', () => {
    createInterceptor().intercept(new HttpRequest('POST', `${backendUrl}auth/public/login`, {}), handler);

    expect(handler.handle.calls.mostRecent().args[0].headers.has('X-XSRF-TOKEN')).toBeFalse();
  });

  it('does not add credentials to other origins or paths', () => {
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
      createInterceptor().intercept(new HttpRequest('GET', url), handler);
      const request = handler.handle.calls.mostRecent().args[0];
      expect(request.headers.has('X-Kendo-Auth-Mode')).withContext(url).toBeFalse();
      expect(request.headers.has('X-Session')).withContext(url).toBeFalse();
      expect(request.withCredentials).withContext(url).toBeFalse();
    }
    expect(cookies.get).not.toHaveBeenCalled();
  });

  it('supports a relative backend URL and rejects invalid configuration', () => {
    environment.getBackendUrl.and.returnValue('/api');
    createInterceptor().intercept(new HttpRequest('GET', '/api/roles'), handler);
    const relative = handler.handle.calls.mostRecent().args[0];
    expect(relative.headers.get('X-Kendo-Auth-Mode')).toBe('cookie');
    expect(relative.withCredentials).toBeTrue();

    environment.getBackendUrl.and.returnValue('http://[');
    createInterceptor().intercept(new HttpRequest('GET', '/api/roles'), handler);
    expect(handler.handle.calls.mostRecent().args[0].headers.has('X-Kendo-Auth-Mode')).toBeFalse();

    environment.getBackendUrl.and.returnValue('');
    createInterceptor().intercept(new HttpRequest('GET', '/api/roles'), handler);
    expect(handler.handle.calls.mostRecent().args[0].headers.has('X-Kendo-Auth-Mode')).toBeFalse();
  });

  it('does not touch explicitly supplied credentials for other services', () => {
    const request = new HttpRequest('GET', 'https://other.example.test/data', {
      headers: new HttpHeaders({Authorization: 'Bearer third-party-token'})
    });
    createInterceptor().intercept(request, handler);

    const sent = handler.handle.calls.mostRecent().args[0];
    expect(sent.headers.get('Authorization')).toBe('Bearer third-party-token');
    expect(sent.withCredentials).toBeFalse();
    expect(cookies.get).not.toHaveBeenCalled();
  });
});
