import type { Mock, MockedObject } from "vitest";
import { NEVER, of } from 'rxjs';
import { Message } from '@stomp/stompjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { TranslocoService } from '@jsverse/transloco';
import { MessageService } from './message.service';
import { LoggerService } from './logger.service';
import { RxStompService } from '../websockets/rx-stomp.service';
import { EnvironmentService } from '../environment.service';
import { LoginService } from './login.service';

describe('MessageService', () => {
    let snackBar: MockedObject<BiitSnackbarService>;
    let stomp: MockedObject<RxStompService>;
    let login: MockedObject<LoginService>;
    let translate: MockedObject<TranslocoService>;
    let logger: MockedObject<LoggerService>;
    let environment: MockedObject<EnvironmentService>;
    let service: MessageService;

    beforeEach(() => {
        snackBar = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        translate = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        logger = {
            sendError: vi.fn().mockName("LoggerService.sendError")
        } as unknown as MockedObject<LoggerService>;
        stomp = {
            watch: vi.fn().mockName("RxStompService.watch"),
            connected$: NEVER
        } as unknown as MockedObject<RxStompService>;
        environment = {
            getWebsocketPrefix: vi.fn().mockName("EnvironmentService.getWebsocketPrefix")
        } as unknown as MockedObject<EnvironmentService>;
        login = {
            getTenantId: vi.fn().mockName("LoginService.getTenantId"),
            getJwtRoles: vi.fn().mockName("LoginService.getJwtRoles")
        } as unknown as MockedObject<LoginService>;
        (translate.translate as unknown as Mock).mockImplementation((message: string) => message);
        environment.getWebsocketPrefix.mockReturnValue('/backend');
        login.getTenantId.mockReturnValue(1);
        login.getJwtRoles.mockReturnValue([]);
        stomp.watch.mockReturnValue(NEVER);
        service = new MessageService(snackBar, translate, logger, stomp, environment, login);
    });

    it('shows a repeated error only once during the deduplication window', () => {
        service.errorMessage('The backend is unavailable');
        service.errorMessage('The backend is unavailable');

        expect(snackBar.showNotification).toHaveBeenCalledTimes(1);
        expect(snackBar.showNotification).toHaveBeenCalledWith('The backend is unavailable', NotificationType.ERROR, undefined, 10);
    });

    it('does not suppress distinct errors', () => {
        service.errorMessage('First error');
        service.errorMessage('Second error');

        expect(snackBar.showNotification).toHaveBeenCalledTimes(2);
    });

    it('shows a repeated success message only once during the deduplication window', () => {
        service.infoMessage('Saved successfully');
        service.infoMessage('Saved successfully');

        expect(snackBar.showNotification).toHaveBeenCalledTimes(1);
    });

    it('does not subscribe to administrative messages for read-only sessions', () => {
        const connected = createServiceWithConnection(of(undefined), ['GUEST']);

        expect(connected.stomp.watch).not.toHaveBeenCalled();
    });

    it('subscribes to administrative messages for management roles', () => {
        const connected = createServiceWithConnection(of(undefined), ['VIEWER']);

        expect(connected.stomp.watch).toHaveBeenCalledWith('/backend/tenant/1/messages');
    });

    it('shows warnings, backend errors and received websocket messages', () => {
        service.warningMessage('Careful');
        expect(snackBar.showNotification).toHaveBeenCalledWith('Careful', NotificationType.WARNING, undefined, 7);

        service.backendErrorMessage(403, 'FORBIDDEN');
        expect(snackBar.showNotification).toHaveBeenCalledWith("Error '403' with code 'FORBIDDEN' received.", NotificationType.ERROR, undefined, 5);

        (logger as any).sendError.mockClear();
        service.handleError<number>('saving', 0)(new Error('offline')).subscribe(result => expect(result).toBe(0));
        expect(logger.sendError).toHaveBeenCalled();
        service.logOnlyError<string>('loading')('invalid').subscribe(result => expect(result).toBeUndefined());

        service.ngOnDestroy();
    });

    it('formats unknown error values without stringifying objects', () => {
        service.handleError<number>('error-branch', 0)(new Error('offline')).subscribe();
        expect((vi.mocked(logger.sendError).mock.lastCall![0] as any).message).toBe('error-branch failed: offline');

        service.logOnlyError<string>('string-branch')('invalid').subscribe();
        expect((vi.mocked(logger.sendError).mock.lastCall![0] as any).message).toBe('string-branch failed: invalid');

        service.logOnlyError<number>('other-branch')({ code: 500 }).subscribe();
        expect((vi.mocked(logger.sendError).mock.lastCall![0] as any).message).toBe('other-branch failed: ');
    });

    it('translates websocket payloads and ignores malformed ones', () => {
        vi.spyOn(console, 'error').mockReturnValue(undefined);
        const messages = [
            { body: JSON.stringify({ payload: 'score.updated', parameters: {}, type: 'WARNING' }) },
            { body: JSON.stringify({ payload: 'fight.finished', parameters: {}, type: 'unknown' }) },
            { body: 'not-json' }
        ] as Message[];
        const localStomp = {
            watch: vi.fn().mockName("RxStompService.watch"),
            connected$: of(undefined) as any
        };
        localStomp.watch.mockReturnValue(of(...messages));
        const localLogin = {
            getTenantId: vi.fn().mockName("LoginService.getTenantId"),
            getJwtRoles: vi.fn().mockName("LoginService.getJwtRoles")
        };
        localLogin.getTenantId.mockReturnValue(1);
        localLogin.getJwtRoles.mockReturnValue(['ADMIN']);
        const localService = new MessageService(snackBar, translate, logger, localStomp as unknown as RxStompService, environment, localLogin as unknown as LoginService);

        expect(snackBar.showNotification).toHaveBeenCalledWith('score.updated', NotificationType.WARNING, undefined, 7);
        expect(snackBar.showNotification).toHaveBeenCalledWith('fight.finished', NotificationType.SUCCESS, undefined, 4);
        expect(console.error).toHaveBeenCalledWith('Invalid message payload', 'not-json', expect.any(Error));
        localService.ngOnDestroy();
    });

    function createServiceWithConnection(connected$: any, roles: string[]) {
        const localStomp = {
            watch: vi.fn().mockName("RxStompService.watch"),
            connected$
        };
        const localLogin = {
            getTenantId: vi.fn().mockName("LoginService.getTenantId"),
            getJwtRoles: vi.fn().mockName("LoginService.getJwtRoles")
        };
        localStomp.watch.mockReturnValue(NEVER);
        localLogin.getTenantId.mockReturnValue(1);
        localLogin.getJwtRoles.mockReturnValue(roles);
        const localService = new MessageService(snackBar, translate, logger, localStomp as unknown as RxStompService, environment, localLogin as unknown as LoginService);
        return { service: localService, stomp: localStomp };
    }
});
