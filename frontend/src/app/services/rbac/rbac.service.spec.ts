import { CookieService } from 'ngx-cookie-service';
import { of } from 'rxjs';
import { UserService } from '../user.service';
import { ActivityService } from './activity.service';
import { RbacActivity } from './rbac.activity';
import { RbacService } from './rbac.service';
import { UserRoles } from './user-roles';

describe('RbacService', () => {
    it('loads roles for an authenticated session and delegates activity checks', () => {
        const users = {
            getRoles: vi.fn().mockName("UserService.getRoles")
        };
        const cookies = {
            get: vi.fn().mockName("CookieService.get")
        };
        const activities = {
            setRoles: vi.fn().mockName("ActivityService.setRoles"),
            isAllowed: vi.fn().mockName("ActivityService.isAllowed"),
            activities: []
        };
        users.getRoles.mockReturnValue(of([UserRoles.VIEWER]));
        cookies.get.mockReturnValue('token');
        activities.isAllowed.mockReturnValue(true);
        const service = new RbacService(users as unknown as UserService, cookies as unknown as CookieService,
            activities as unknown as ActivityService);
        expect(activities.setRoles).toHaveBeenCalledWith([UserRoles.VIEWER]);
        expect(service.isAllowed(undefined)).toBe(true);
        expect(activities.isAllowed).toHaveBeenCalledWith(undefined);
        expect(service.getActivities()).toEqual([]);
    });

    it('does not request roles when no session cookie is present', () => {
        const users = {
            getRoles: vi.fn().mockName("UserService.getRoles")
        };
        const cookies = {
            get: vi.fn().mockName("CookieService.get")
        };
        const activities = {
            setRoles: vi.fn().mockName("ActivityService.setRoles"),
            isAllowed: vi.fn().mockName("ActivityService.isAllowed")
        };
        cookies.get.mockReturnValue('');
        new RbacService(users as unknown as UserService, cookies as unknown as CookieService,
            activities as unknown as ActivityService);
        expect(users.getRoles).not.toHaveBeenCalled();
    });
});
