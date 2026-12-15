import {Router} from '@angular/router';
import {AuthGuardService} from './auth-guard.service';
import {UserSessionService} from './user-session.service';

describe('AuthGuardService', () => {
  it('allows a valid session', () => {
    const router = {navigate: vi.fn()};
    const session = {isTokenExpired: vi.fn().mockReturnValue(false)};
    expect(new AuthGuardService(router as unknown as Router, session as unknown as UserSessionService).canActivate()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects an expired session to login', () => {
    const router = {navigate: vi.fn()};
    const session = {isTokenExpired: vi.fn().mockReturnValue(true)};
    expect(new AuthGuardService(router as unknown as Router, session as unknown as UserSessionService).canActivate()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/login'], {queryParams: {expired: ''}});
  });
});
