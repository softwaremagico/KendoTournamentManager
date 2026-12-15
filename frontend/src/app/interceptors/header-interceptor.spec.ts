import type { MockedObject } from "vitest";
import { HttpHandler, HttpHeaders, HttpRequest } from '@angular/common/http';
import { of } from 'rxjs';
import { HeaderInterceptor } from './header-interceptor';
import { EnvironmentService } from '../environment.service';
import { CookieService } from 'ngx-cookie-service';

describe('HeaderInterceptor', () => {
    const backendUrl: string = 'https://api.example.test/kendo-tournament-backend/';
    let environment: MockedObject<EnvironmentService>;
    let cookies: MockedObject<CookieService>;
    let handler: MockedObject<HttpHandler>;

    function createInterceptor(): HeaderInterceptor {
        return new HeaderInterceptor(environment, cookies);
    }

    beforeEach(() => {
        environment = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        } as unknown as MockedObject<EnvironmentService>;
        environment.getBackendUrl.mockReturnValue(backendUrl);
        cookies = {
            get: vi.fn().mockName("CookieService.get")
        } as unknown as MockedObject<CookieService>;
        cookies.get.mockReturnValue('');
        handler = {
            handle: vi.fn().mockName("HttpHandler.handle")
        } as unknown as MockedObject<HttpHandler>;
        handler.handle.mockReturnValue(of());
        localStorage.removeItem('session');
    });

    afterEach(() => localStorage.removeItem('session'));

    it('leaves requests outside the configured backend untouched', () => {
        createInterceptor().intercept(new HttpRequest('GET', 'https://external.example/data'), handler);

        const request = vi.mocked(handler.handle).mock.lastCall![0];
        expect(request.withCredentials).toBe(false);
        expect(request.headers.has('X-Kendo-Auth-Mode')).toBe(false);
        expect(cookies.get).not.toHaveBeenCalled();
    });

    it('never sends an Authorization header and enables credentialed cookie requests', () => {
        localStorage.setItem('session', 'session-id');
        const request = new HttpRequest('POST', `${backendUrl}tournaments`, {}, { headers: new HttpHeaders({ Authorization: 'Bearer leaked-token' }) });

        createInterceptor().intercept(request, handler);

        const sent = vi.mocked(handler.handle).mock.lastCall![0];
        expect(sent.headers.has('Authorization')).toBe(false);
        expect(sent.headers.get('X-Kendo-Auth-Mode')).toBe('cookie');
        expect(sent.headers.get('X-Session')).toBe('session-id');
        expect(sent.withCredentials).toBe(true);
    });

    it('echoes the CSRF cookie in the configured header', () => {
        cookies.get.mockReturnValue('csrf-token');

        createInterceptor().intercept(new HttpRequest('DELETE', `${backendUrl}tournaments/1`), handler);

        const sent = vi.mocked(handler.handle).mock.lastCall![0];
        expect(cookies.get).toHaveBeenCalledWith('XSRF-TOKEN');
        expect(sent.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    });

    it('omits the CSRF header when the cookie is not present yet', () => {
        createInterceptor().intercept(new HttpRequest('POST', `${backendUrl}auth/public/login`, {}), handler);

        expect(vi.mocked(handler.handle).mock.lastCall![0].headers.has('X-XSRF-TOKEN')).toBe(false);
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
            const request = vi.mocked(handler.handle).mock.lastCall![0];
            expect(request.headers.has('X-Kendo-Auth-Mode'), url).toBe(false);
            expect(request.headers.has('X-Session'), url).toBe(false);
            expect(request.withCredentials, url).toBe(false);
        }
        expect(cookies.get).not.toHaveBeenCalled();
    });

    it('supports a relative backend URL and rejects invalid configuration', () => {
        environment.getBackendUrl.mockReturnValue('/api');
        createInterceptor().intercept(new HttpRequest('GET', '/api/roles'), handler);
        const relative = vi.mocked(handler.handle).mock.lastCall![0];
        expect(relative.headers.get('X-Kendo-Auth-Mode')).toBe('cookie');
        expect(relative.withCredentials).toBe(true);

        environment.getBackendUrl.mockReturnValue('http://[');
        createInterceptor().intercept(new HttpRequest('GET', '/api/roles'), handler);
        expect(vi.mocked(handler.handle).mock.lastCall![0].headers.has('X-Kendo-Auth-Mode')).toBe(false);

        environment.getBackendUrl.mockReturnValue('');
        createInterceptor().intercept(new HttpRequest('GET', '/api/roles'), handler);
        expect(vi.mocked(handler.handle).mock.lastCall![0].headers.has('X-Kendo-Auth-Mode')).toBe(false);
    });

    it('does not touch explicitly supplied credentials for other services', () => {
        const request = new HttpRequest('GET', 'https://other.example.test/data', {
            headers: new HttpHeaders({ Authorization: 'Bearer third-party-token' })
        });
        createInterceptor().intercept(request, handler);

        const sent = vi.mocked(handler.handle).mock.lastCall![0];
        expect(sent.headers.get('Authorization')).toBe('Bearer third-party-token');
        expect(sent.withCredentials).toBe(false);
        expect(cookies.get).not.toHaveBeenCalled();
    });
});
