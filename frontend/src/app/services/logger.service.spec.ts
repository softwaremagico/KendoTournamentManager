import type { Mock, MockedObject } from "vitest";
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { EnvironmentService } from '../environment.service';
import { LoginService } from './login.service';
import { LoggerService } from './logger.service';

describe('LoggerService', () => {
    let http: MockedObject<HttpClient>;
    let environment: MockedObject<EnvironmentService>;
    let login: MockedObject<LoginService>;
    let service: LoggerService;

    beforeEach(() => {
        http = {
            post: vi.fn().mockName("HttpClient.post")
        } as unknown as MockedObject<HttpClient>;
        (http.post as Mock).mockReturnValue(of(undefined));
        environment = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        } as unknown as MockedObject<EnvironmentService>;
        environment.getBackendUrl.mockReturnValue('/backend');
        login = {
            isLoggedIn: vi.fn().mockName("LoginService.isLoggedIn")
        } as unknown as MockedObject<LoginService>;
        service = new LoggerService(http, environment, login);
    });

    it('does not send telemetry without an authenticated session', () => {
        login.isLoggedIn.mockReturnValue(false);

        service.info('anonymous event');

        expect(http.post).not.toHaveBeenCalled();
    });

    it('sends telemetry for an authenticated session', () => {
        login.isLoggedIn.mockReturnValue(true);

        service.warning('authenticated event');

        expect(http.post).toHaveBeenCalledWith('/backend/logger/warning', expect.objectContaining({ message: 'authenticated event' }));
    });
});
