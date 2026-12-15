import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { AuthenticatedUserFormComponent } from './authenticated-user-form.component';
import { RbacService } from '../../services/rbac/rbac.service';
import { TranslocoService } from '@jsverse/transloco';
import { UserService } from '../../services/user.service';
import { UserSessionService } from '../../services/user-session.service';
import { ActivityService } from '../../services/rbac/activity.service';
import { AuthenticatedUser } from '../../models/authenticated-user';
import { AuthenticatedUserFormValidationFields } from './authenticated-user-form-validation-fields';

describe('AuthenticatedUserFormComponent', () => {
    let component: AuthenticatedUserFormComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let userServiceSpy: MockedObject<UserService>;
    let sessionServiceSpy: MockedObject<UserSessionService>;
    let activityServiceSpy: MockedObject<ActivityService>;

    const buildValidUser = (id?: number): AuthenticatedUser => ({
        id,
        username: 'john.doe',
        name: 'John',
        lastname: 'Doe',
        password: 'SecurePass123',
        roles: []
    } as unknown as AuthenticatedUser);

    const loggedUser = buildValidUser(99);

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        userServiceSpy = {
            add: vi.fn().mockName("UserService.add"),
            update: vi.fn().mockName("UserService.update"),
            updatePassword: vi.fn().mockName("UserService.updatePassword"),
            updateUserPassword: vi.fn().mockName("UserService.updateUserPassword")
        } as unknown as MockedObject<UserService>;
        sessionServiceSpy = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        activityServiceSpy = {
            isAllowed: vi.fn().mockName("ActivityService.isAllowed")
        } as unknown as MockedObject<ActivityService>;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        activityServiceSpy.isAllowed.mockReturnValue(false);
        translocoServiceSpy.translate.mockReturnValue('validation error');
        sessionServiceSpy.getUser.mockReturnValue(loggedUser);

        component = new AuthenticatedUserFormComponent(rbacServiceSpy, translocoServiceSpy, biitSnackbarServiceSpy, userServiceSpy, sessionServiceSpy, activityServiceSpy);
        component.user = buildValidUser(1);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load the logged user in ngOnInit', () => {
        component.ngOnInit();

        expect(sessionServiceSpy.getUser).toHaveBeenCalled();
        expect((component as any).loggedUser).toEqual(loggedUser);
    });

    it('should generate password on ngOnInit for new user', () => {
        component.user = buildValidUser(undefined);

        component.ngOnInit();

        expect(component.user.password).toBeTruthy();
        expect((component as any).pwdVerification).toBe(component.user.password);
    });

    it('should not generate password on ngOnInit for existing user', () => {
        component.user = buildValidUser(5);
        component.user.password = 'existing-password';

        component.ngOnInit();

        expect(component.user.password).toBe('existing-password');
    });

    it('should validate successfully with valid user data', () => {
        component.user = buildValidUser(5);
        component.user.password = undefined as any;
        (component as any).pwdVerification = '';

        const result = (component as any).validate();

        expect(result).toBe(true);
        expect((component as any).errors.size).toBe(0);
    });

    it('should fail validation when username has spaces', () => {
        component.user = buildValidUser(1);
        component.user.username = 'john doe';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(AuthenticatedUserFormValidationFields.USERNAME_INVALID)).toBe(true);
    });

    it('should fail validation when name is missing', () => {
        component.user = buildValidUser(1);
        component.user.name = undefined as any;

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(AuthenticatedUserFormValidationFields.NAME_MANDATORY)).toBe(true);
    });

    it('should fail validation when lastname is missing', () => {
        component.user = buildValidUser(1);
        component.user.lastname = undefined as any;

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(AuthenticatedUserFormValidationFields.LASTNAME_MANDATORY)).toBe(true);
    });

    it('should fail validation when new user has no password', () => {
        component.user = buildValidUser(undefined);
        component.user.password = undefined as any;

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(AuthenticatedUserFormValidationFields.PASSWORD_MANDATORY)).toBe(true);
    });

    it('should fail validation when password verification does not match for new user', () => {
        component.user = buildValidUser(undefined);
        component.user.password = 'Password1';
        (component as any).pwdVerification = 'DifferentPassword';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(AuthenticatedUserFormValidationFields.PASSWORD_MISMATCH)).toBe(true);
    });

    it('should call update service when user has id on onSave', () => {
        component.user = buildValidUser(5);
        component.user.password = undefined as any;
        (component as any).pwdVerification = '';
        userServiceSpy.update.mockReturnValue(of(component.user));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        (component as any).onSave();

        expect(userServiceSpy.update).toHaveBeenCalledWith(component.user);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should call add service when user has no id on onSave', () => {
        component.user = buildValidUser(undefined);
        component.user.password = 'SecurePass123';
        (component as any).pwdVerification = 'SecurePass123';
        userServiceSpy.add.mockReturnValue(of(component.user));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        (component as any).onSave();

        expect(userServiceSpy.add).toHaveBeenCalledWith(component.user);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should show warning notification when validation fails on onSave', () => {
        component.user = buildValidUser(1);
        component.user.name = undefined as any;

        (component as any).onSave();

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('validation error', NotificationType.WARNING);
        expect(userServiceSpy.update).not.toHaveBeenCalled();
    });

    it('should generate password and align pwdVerification', () => {
        component.user = buildValidUser(undefined);
        component.user.password = undefined as any;

        (component as any).generatePassword();

        expect(component.user.password).toBeTruthy();
        expect((component as any).pwdVerification).toBe(component.user.password);
    });
});
