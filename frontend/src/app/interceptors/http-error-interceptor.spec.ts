import {HttpErrorResponse, HttpRequest} from '@angular/common/http';
import {Router} from '@angular/router';
import {throwError} from 'rxjs';
import {EnvironmentService} from '../environment.service';
import {LoginService} from '../services/login.service';
import {MessageService} from '../services/message.service';
import {HttpErrorInterceptor} from './http-error-interceptor';

describe('HttpErrorInterceptor', () => {
  const backendUrl: string = 'https://backend.example.com';
  let router: jasmine.SpyObj<Router>;
  let loginService: jasmine.SpyObj<LoginService>;
  let messageService: jasmine.SpyObj<MessageService>;
  let environmentService: jasmine.SpyObj<EnvironmentService>;
  let interceptor: HttpErrorInterceptor;

  beforeEach(() => {
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);
    loginService = jasmine.createSpyObj<LoginService>('LoginService', ['isLoggedIn', 'logout']);
    messageService = jasmine.createSpyObj<MessageService>('MessageService', ['warningMessage']);
    environmentService = jasmine.createSpyObj<EnvironmentService>('EnvironmentService', ['getBackendUrl']);
    environmentService.getBackendUrl.and.returnValue(backendUrl);
    interceptor = new HttpErrorInterceptor(router, loginService, messageService, environmentService);
  });

  function run(status: number, url: string): Promise<unknown> {
    const request: HttpRequest<unknown> = new HttpRequest('GET', url);
    const error: HttpErrorResponse = new HttpErrorResponse({status, url});
    return new Promise<unknown>(resolve => {
      interceptor.intercept(request, {handle: () => throwError(() => error)}).subscribe({
        error: (thrown: unknown) => resolve(thrown)
      });
    });
  }

  it('logs out and redirects when an authenticated backend session becomes invalid', async () => {
    loginService.isLoggedIn.and.returnValue(true);

    await run(401, `${backendUrl}/tournaments`);

    expect(loginService.logout).toHaveBeenCalled();
    expect(messageService.warningMessage).toHaveBeenCalledWith('userLoggedOutMessage');
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {queryParams: {returnUrl: '/tournaments'}});
  });

  it('does not log out anonymous requests', async () => {
    loginService.isLoggedIn.and.returnValue(false);

    await run(401, `${backendUrl}/tournaments`);

    expect(loginService.logout).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('lets public endpoints report their own authentication errors', async () => {
    loginService.isLoggedIn.and.returnValue(true);

    await run(401, `${backendUrl}/auth/public/login`);

    expect(loginService.logout).not.toHaveBeenCalled();
  });

  it('ignores non-session error statuses and foreign origins', async () => {
    loginService.isLoggedIn.and.returnValue(true);

    await run(500, `${backendUrl}/tournaments`);
    await run(401, 'https://external.example.com/tournaments');

    expect(loginService.logout).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
