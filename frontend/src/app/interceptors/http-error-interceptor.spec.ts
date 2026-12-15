import type { MockedObject } from "vitest";
import { HttpErrorResponse, HttpRequest } from '@angular/common/http';
import { Router } from '@angular/router';
import { throwError } from 'rxjs';
import { EnvironmentService } from '../environment.service';
import { LoginService } from '../services/login.service';
import { MessageService } from '../services/message.service';
import { HttpErrorInterceptor } from './http-error-interceptor';

describe('HttpErrorInterceptor', () => {
    const backendUrl: string = 'https://backend.example.com';
    let router: MockedObject<Router>;
    let loginService: MockedObject<LoginService>;
    let messageService: MockedObject<MessageService>;
    let environmentService: MockedObject<EnvironmentService>;
    let interceptor: HttpErrorInterceptor;

    beforeEach(() => {
        router = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        router.navigate.mockResolvedValue(true);
        loginService = {
            isLoggedIn: vi.fn().mockName("LoginService.isLoggedIn"),
            logout: vi.fn().mockName("LoginService.logout")
        } as unknown as MockedObject<LoginService>;
        messageService = {
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;
        environmentService = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        } as unknown as MockedObject<EnvironmentService>;
        environmentService.getBackendUrl.mockReturnValue(backendUrl);
        interceptor = new HttpErrorInterceptor(router, loginService, messageService, environmentService);
    });

    function run(status: number, url: string): Promise<unknown> {
        const request: HttpRequest<unknown> = new HttpRequest('GET', url);
        const error: HttpErrorResponse = new HttpErrorResponse({ status, url });
        return new Promise<unknown>(resolve => {
            interceptor.intercept(request, { handle: () => throwError(() => error) }).subscribe({
                error: (thrown: unknown) => resolve(thrown)
            });
        });
    }

    it('logs out and redirects when an authenticated backend session becomes invalid', async () => {
        loginService.isLoggedIn.mockReturnValue(true);

        await run(401, `${backendUrl}/tournaments`);

        expect(loginService.logout).toHaveBeenCalled();
        expect(messageService.warningMessage).toHaveBeenCalledWith('userLoggedOutMessage');
        expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/tournaments' } });
    });

    it('does not log out anonymous requests', async () => {
        loginService.isLoggedIn.mockReturnValue(false);

        await run(401, `${backendUrl}/tournaments`);

        expect(loginService.logout).not.toHaveBeenCalled();
        expect(router.navigate).not.toHaveBeenCalled();
    });

    it('lets public endpoints report their own authentication errors', async () => {
        loginService.isLoggedIn.mockReturnValue(true);

        await run(401, `${backendUrl}/auth/public/login`);

        expect(loginService.logout).not.toHaveBeenCalled();
    });

    it('ignores non-session error statuses and foreign origins', async () => {
        loginService.isLoggedIn.mockReturnValue(true);

        await run(500, `${backendUrl}/tournaments`);
        await run(401, 'https://external.example.com/tournaments');

        expect(loginService.logout).not.toHaveBeenCalled();
        expect(router.navigate).not.toHaveBeenCalled();
    });
});
