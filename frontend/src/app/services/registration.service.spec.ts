import type { Mock, MockedObject } from "vitest";
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { of } from 'rxjs';
import { EnvironmentService } from '../environment.service';
import { RoleType } from '../models/role-type';
import { LoggerService } from './logger.service';
import { MessageService } from './message.service';
import { SystemOverloadService } from './notifications/system-overload.service';
import { RegistrationService } from './registration.service';
import { RegistrationConfiguration, RegistrationRequest, RegistrationResponse } from './models/registration.model';

describe('RegistrationService', () => {
    let http: MockedObject<HttpClient>;
    let environment: MockedObject<EnvironmentService>;
    let messages: MockedObject<MessageService>;
    let logger: MockedObject<LoggerService>;
    let busy: SystemOverloadService;
    let service: RegistrationService;

    beforeEach(() => {
        http = {
            get: vi.fn().mockName("HttpClient.get"),
            post: vi.fn().mockName("HttpClient.post")
        } as unknown as MockedObject<HttpClient>;
        (http.get as Mock).mockReturnValue(of({ tournamentName: 'Cup', clubs: [], availableRoles: ['COMPETITOR'] }));
        (http.post as Mock).mockReturnValue(of({ name: 'Aki' }));
        environment = {
            getBackendUrl: vi.fn().mockName("EnvironmentService.getBackendUrl")
        } as unknown as MockedObject<EnvironmentService>;
        environment.getBackendUrl.mockReturnValue('/backend');
        messages = {
            handleError: vi.fn().mockName("MessageService.handleError")
        } as unknown as MockedObject<MessageService>;
        (messages.handleError as Mock).mockReturnValue(() => of(undefined));
        logger = {
            info: vi.fn().mockName("LoggerService.info")
        } as unknown as MockedObject<LoggerService>;
        busy = { isBusy: {
                next: vi.fn().mockName("isBusy.next")
            } } as unknown as SystemOverloadService;
        service = new RegistrationService(http, environment, messages, logger, busy);
    });

    function sentHeaders(spy: Mock, optionsIndex: number): HttpHeaders {
        const options = vi.mocked(spy).mock.lastCall![optionsIndex] as {
            headers: HttpHeaders;
        };
        return options.headers;
    }

    it('requests the public configuration with the invitation in a header', () => {
        let configuration: RegistrationConfiguration | undefined;
        service.configuration('jwt.invitation').subscribe(value => configuration = value);

        expect(http.get).toHaveBeenCalledWith('/backend/registration/public/configuration', expect.any(Object));
        expect(sentHeaders(http.get as Mock, 1).get('X-Registration-Invitation')).toBe('jwt.invitation');
        expect(configuration?.tournamentName).toBe('Cup');
    });

    it('posts the public registration request with the invitation in a header', () => {
        const request: RegistrationRequest = {
            idCard: '1234', name: 'Aki', lastname: 'Takeshi', roles: [RoleType.COMPETITOR], clubId: 3
        };
        let response: RegistrationResponse | undefined;
        service.register('jwt.invitation', request).subscribe(value => response = value);

        expect(http.post).toHaveBeenCalledWith('/backend/registration/public/register', request, expect.any(Object));
        expect(sentHeaders(http.post as Mock, 2).get('X-Registration-Invitation')).toBe('jwt.invitation');
        expect(response?.name).toBe('Aki');
    });

    it('keeps the invitation out of the URL and releases the busy state', () => {
        service.configuration('a b/c').subscribe();

        const url = vi.mocked((http.get as Mock)).mock.lastCall![0] as string;
        expect(url).not.toContain('invitation');
        expect(sentHeaders(http.get as Mock, 1).get('X-Registration-Invitation')).toBe('a b/c');
        expect(busy.isBusy.next).toHaveBeenCalledWith(false);
    });
});
