import { ActivityService } from './activity.service';
import { RbacActivity } from './rbac.activity';
import { UserRoles } from './user-roles';

describe('ActivityService', () => {
    it('grants all admin activities to super administrators', () => {
        const service = new ActivityService();

        service.setRoles([UserRoles.SUPER_ADMIN]);

        expect(service.isAllowed(RbacActivity.CREATE_USER)).toBe(true);
        expect(service.isAllowed(RbacActivity.DELETE_TOURNAMENT)).toBe(true);
        expect(service.isAllowed(RbacActivity.UPDATE_OTHERS_PASSWORD)).toBe(true);
        expect(service.isAllowed(RbacActivity.CHANGE_OTHERS_PASSWORD)).toBe(true);
    });

    it('does not allow editors to change other users passwords', () => {
        const service = new ActivityService();

        service.setRoles([UserRoles.EDITOR]);

        expect(service.isAllowed(RbacActivity.CHANGE_OTHERS_PASSWORD)).toBe(false);
        expect(service.isAllowed(RbacActivity.CHANGE_PASSWORD)).toBe(true);
    });

    it('grants read-only activities to viewers and guests', () => {
        const service = new ActivityService();

        service.setRoles([UserRoles.VIEWER, UserRoles.GUEST]);

        expect(service.hasRoles()).toBe(true);
        expect(service.isAllowed(RbacActivity.READ_ALL_TOURNAMENTS)).toBe(true);
        expect(service.isAllowed(RbacActivity.READ_ONE_TOURNAMENT)).toBe(true);
        expect(service.isAllowed(RbacActivity.DOWNLOAD_PDF)).toBe(true);
        expect(service.isAllowed(RbacActivity.CREATE_USER)).toBe(false);
        expect((service as any).activities).toContain(RbacActivity.WIKI_ACCESS);

        service.clear();
        expect(service.hasRoles()).toBe(false);
        expect(service.isAllowed(RbacActivity.CREATE_USER)).toBe(false);
        expect(service.isAllowed(undefined)).toBe(false);
    });
});
