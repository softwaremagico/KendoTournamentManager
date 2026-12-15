import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { AuthenticatedUser } from '../../models/authenticated-user';
import { MessageService } from '../../services/message.service';
import { UserService } from '../../services/user.service';
import { UserSessionService } from '../../services/user-session.service';
import { PasswordFormValidationFields } from './password-form-validation-fields';
import { ResetPasswordComponent } from './reset-password.component';

describe('ResetPasswordComponent', () => {
    let component: ResetPasswordComponent;
    let userServiceSpy: MockedObject<UserService>;
    let sessionServiceSpy: MockedObject<UserSessionService>;
    let translocoSpy: MockedObject<any>;
    let biitSnackbarServiceSpy: MockedObject<any>;
    let messageServiceSpy: MockedObject<MessageService>;

    const createUser = (id?: number): AuthenticatedUser => ({
        id,
        username: 'admin'
    } as AuthenticatedUser);

    beforeEach(() => {
        userServiceSpy = {
            updatePassword: vi.fn().mockName("UserService.updatePassword")
        } as unknown as MockedObject<UserService>;
        sessionServiceSpy = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        translocoSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<any>;
        biitSnackbarServiceSpy = {
            open: vi.fn().mockName("BiitSnackbarService.open")
        } as unknown as MockedObject<any>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage")
        } as unknown as MockedObject<MessageService>;

        translocoSpy.translate.mockReturnValue('error message');

        component = new ResetPasswordComponent(userServiceSpy, sessionServiceSpy, translocoSpy, biitSnackbarServiceSpy, messageServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load loggedUser from session on ngOnInit', () => {
        const user = createUser(1);
        sessionServiceSpy.getUser.mockReturnValue(user);
        component.user = createUser(1);

        component.ngOnInit();

        expect((component as any).loggedUser).toBe(user);
    });

    it('should generate password on ngOnInit when user has no id', () => {
        sessionServiceSpy.getUser.mockReturnValue(undefined);
        component.user = createUser(undefined);
        vi.spyOn(component as any, 'generatePassword');

        component.ngOnInit();

        expect((component as any).generatePassword).toHaveBeenCalled();
    });

    it('should NOT generate password on ngOnInit when user already has id', () => {
        sessionServiceSpy.getUser.mockReturnValue(undefined);
        component.user = createUser(5);
        vi.spyOn(component as any, 'generatePassword').mockReturnValue(undefined);

        component.ngOnInit();

        expect((component as any).generatePassword).not.toHaveBeenCalled();
    });

    it('should generate password and set pwdVerification when generatePassword is called', () => {
        component.user = createUser(1);

        (component as any).generatePassword();

        expect((component as any).newPassword).toBeTruthy();
        expect((component as any).pwdVerification).toBe((component as any).newPassword);
    });

    it('should emit onClosed when close is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.close();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });

    it('should add OLD_PASSWORD_MANDATORY error when oldPassword is empty on validate', () => {
        (component as any).oldPassword = '';
        (component as any).newPassword = 'abc123';
        (component as any).pwdVerification = 'abc123';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(PasswordFormValidationFields.OLD_PASSWORD_MANDATORY)).toBe(true);
    });

    it('should add PASSWORD_MANDATORY error when newPassword is empty on validate', () => {
        (component as any).oldPassword = 'old';
        (component as any).newPassword = '';
        (component as any).pwdVerification = '';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(PasswordFormValidationFields.PASSWORD_MANDATORY)).toBe(true);
    });

    it('should add PASSWORD_MISMATCH error when passwords do not match on validate', () => {
        (component as any).oldPassword = 'old';
        (component as any).newPassword = 'newPass';
        (component as any).pwdVerification = 'differentPass';

        const result = (component as any).validate();

        expect(result).toBe(false);
        expect((component as any).errors.has(PasswordFormValidationFields.PASSWORD_MISMATCH)).toBe(true);
    });

    it('should return true from validate when all fields are correct', () => {
        (component as any).oldPassword = 'oldPass';
        (component as any).newPassword = 'newPass1!';
        (component as any).pwdVerification = 'newPass1!';

        const result = (component as any).validate();

        expect(result).toBe(true);
    });

    it('should call userService and close on changePassword when validation passes', () => {
        (component as any).oldPassword = 'oldPass';
        (component as any).newPassword = 'newPass1!';
        (component as any).pwdVerification = 'newPass1!';
        vi.spyOn(component, 'close').mockReturnValue(undefined);
        userServiceSpy.updatePassword.mockReturnValue(of(undefined));

        component.changePassword();

        expect(userServiceSpy.updatePassword).toHaveBeenCalledTimes(1);

        expect(userServiceSpy.updatePassword).toHaveBeenCalledWith('oldPass', 'newPass1!');
        expect(component.close).toHaveBeenCalled();
    });

    it('should NOT call userService when validation fails on changePassword', () => {
        (component as any).oldPassword = '';
        (component as any).newPassword = '';
        (component as any).pwdVerification = '';

        component.changePassword();

        expect(userServiceSpy.updatePassword).not.toHaveBeenCalled();
    });
});
