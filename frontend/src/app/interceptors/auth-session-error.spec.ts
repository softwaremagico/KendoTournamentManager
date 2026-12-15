import { Router } from '@angular/router';
import { LoginService } from '../services/login.service';
import { MessageService } from '../services/message.service';
import { logoutAndRedirectToLogin } from './auth-session-error';

describe('auth-session-error', () => {
    it('cierra la sesión, avisa y redirige al login con returnUrl', () => {
        const router = {
            navigate: vi.fn().mockName("Router.navigate")
        };
        const loginService = {
            logout: vi.fn().mockName("LoginService.logout")
        };
        const messageService = {
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        };

        logoutAndRedirectToLogin(router as unknown as Router, loginService as unknown as LoginService,
            messageService as unknown as MessageService);

        expect(loginService.logout).toHaveBeenCalled();
        expect(messageService.warningMessage).toHaveBeenCalledWith('userLoggedOutMessage');
        expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/tournaments' } });
    });
});
