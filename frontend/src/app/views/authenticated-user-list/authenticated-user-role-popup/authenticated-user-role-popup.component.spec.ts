import type { Mock, MockedObject } from "vitest";
import { of } from 'rxjs';
import { AuthenticatedUserRolePopupComponent } from './authenticated-user-role-popup.component';
import { RbacService } from '../../../services/rbac/rbac.service';
import { TranslocoService } from '@jsverse/transloco';
import { UserService } from '../../../services/user.service';
import { MessageService } from '../../../services/message.service';
import { UserRoles } from '../../../services/rbac/user-roles';

describe('AuthenticatedUserRolePopupComponent', () => {
    let component: AuthenticatedUserRolePopupComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let userServiceSpy: MockedObject<UserService>;
    let messageServiceSpy: MockedObject<MessageService>;

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        userServiceSpy = {
            update: vi.fn().mockName("UserService.update")
        } as unknown as MockedObject<UserService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage")
        } as unknown as MockedObject<MessageService>;

        (translocoServiceSpy.translate as Mock).mockImplementation((key: string) => key);

        component = new AuthenticatedUserRolePopupComponent(rbacServiceSpy, translocoServiceSpy, userServiceSpy, messageServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should translate all roles on init and set selected role from user', () => {
        component.user = {
            username: 'john',
            roles: [UserRoles.EDITOR]
        } as any;

        component.ngOnInit();

        expect((component as any).translatedRoles).toHaveLength(UserRoles.toArray().length - 1);
        expect(component.selectedRole).toBe(UserRoles.EDITOR);
        expect(translocoServiceSpy.translate).toHaveBeenCalled();
    });

    it('should emit onClosed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalled();
    });

    it('should update user role and emit onSaved when saveAction succeeds', () => {
        const user = {
            username: 'john',
            roles: [UserRoles.VIEWER]
        } as any;
        component.user = user;
        component.selectedRole = UserRoles.ADMIN;
        userServiceSpy.update.mockReturnValue(of(user));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        component.saveAction();

        expect(user.roles).toEqual([UserRoles.ADMIN]);
        expect(userServiceSpy.update).toHaveBeenCalledTimes(1);
        expect(userServiceSpy.update).toHaveBeenCalledWith(component.user as any);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('roleChanged');
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should not call update when user is undefined', () => {
        component.user = null;
        component.selectedRole = UserRoles.ADMIN;

        component.saveAction();

        expect(userServiceSpy.update).not.toHaveBeenCalled();
    });

    it('should not call update when selected role is invalid', () => {
        component.user = {
            username: 'john',
            roles: [UserRoles.VIEWER]
        } as any;
        component.selectedRole = 'INVALID_ROLE';

        component.saveAction();

        expect(userServiceSpy.update).not.toHaveBeenCalled();
    });
});
