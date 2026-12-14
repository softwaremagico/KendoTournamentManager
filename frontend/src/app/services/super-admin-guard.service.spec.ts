import {SuperAdminGuardService} from './super-admin-guard.service';
import {UserRoles} from './rbac/user-roles';
import {Router} from '@angular/router';
import {UserSessionService} from './user-session.service';

describe('SuperAdminGuardService', () => {
  let router: {navigate: ReturnType<typeof vi.fn>};
  let userSessionService: {getUser: ReturnType<typeof vi.fn>};
  let guard: SuperAdminGuardService;

  beforeEach(() => {
    router = {navigate: vi.fn()};
    userSessionService = {getUser: vi.fn()};
    guard = new SuperAdminGuardService(router as unknown as Router, userSessionService as unknown as UserSessionService);
  });

  it('allows a super administrator', () => {
    userSessionService.getUser.mockReturnValue({roles: [UserRoles.SUPER_ADMIN]});

    expect(guard.canActivate()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects a tenant administrator', () => {
    userSessionService.getUser.mockReturnValue({roles: [UserRoles.ADMIN]});

    expect(guard.canActivate()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['tournaments']);
  });
});
