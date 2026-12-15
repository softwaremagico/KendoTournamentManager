import type { Mock, MockedObject } from "vitest";
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef } from '@angular/core';
import { of } from 'rxjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { AuthenticatedUserListComponent } from './authenticated-user-list.component';
import { UserService } from '../../services/user.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { UserSessionService } from '../../services/user-session.service';
import { TranslocoService } from '@jsverse/transloco';
import { AuthenticatedUser } from '../../models/authenticated-user';
import { UserRoles } from '../../services/rbac/user-roles';

describe('AuthenticatedUserListComponent', () => {
    let component: AuthenticatedUserListComponent;
    let userServiceSpy: MockedObject<UserService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let systemOverloadServiceMock: SystemOverloadService;

    const createUser = (username: string): AuthenticatedUser => ({
        id: username.length,
        username,
        name: 'Name',
        lastname: 'Lastname',
        roles: [UserRoles.VIEWER],
        createdAt: new Date(),
        updatedAt: new Date()
    } as unknown as AuthenticatedUser);

    beforeEach(() => {
        userServiceSpy = {
            getAll: vi.fn().mockName("UserService.getAll"),
            delete: vi.fn().mockName("UserService.delete")
        } as unknown as MockedObject<UserService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        userSessionServiceSpy = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate"),
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        systemOverloadServiceMock = {
            isTransactionalBusy: {
                next: vi.fn().mockName('next')
            }
        } as unknown as SystemOverloadService;

        (translocoServiceSpy.translate as Mock).mockImplementation((key: string) => key);
        (translocoServiceSpy.selectTranslate as Mock).mockImplementation((key: string) => of(`${key}-translated`));
        userServiceSpy.getAll.mockReturnValue(of([]));

        component = new AuthenticatedUserListComponent(userServiceSpy, rbacServiceSpy, systemOverloadServiceMock, userSessionServiceSpy, translocoServiceSpy, biitSnackbarServiceSpy, new DatePipe('en-US'), {
            markForCheck: vi.fn().mockName("ChangeDetectorRef.markForCheck")
        } as unknown as ChangeDetectorRef);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should create a datePipe transform function', () => {
        const transformed = component.datePipe().transform(0);

        expect(transformed).toBeTruthy();
    });

    it('should initialize columns and trigger loadData on ngAfterViewInit', () => {
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);

        component.ngAfterViewInit();

        expect((component as any).columns).toHaveLength(9);
        expect(component.loadData).toHaveBeenCalled();
    });

    it('should load users and clone data on loadData', () => {
        const user = createUser('john');
        userServiceSpy.getAll.mockReturnValue(of([user]));

        component.loadData();

        expect((systemOverloadServiceMock.isTransactionalBusy.next as Mock)).toHaveBeenCalledWith(true);
        expect((component as any).loading).toBe(false);
        expect((component as any).users).toHaveLength(1);
        expect((component as any).users[0]).not.toBe(user);
        expect((systemOverloadServiceMock.isTransactionalBusy.next as Mock)).toHaveBeenCalledWith(false);
    });

    it('should set target with default VIEWER role on addElement', () => {
        component.addElement();

        expect((component as any).target).toBeTruthy();
        expect((component as any).target.roles[0]).toBe(UserRoles.VIEWER);
    });

    it('should set target on editElement only when authenticated user exists', () => {
        const user = createUser('john');

        component.editElement(user);
        expect((component as any).target).toBe(user);

        component.editElement(null as unknown as AuthenticatedUser);
        expect((component as any).target).toBe(user);
    });

    it('should block deleting current user', () => {
        const current = createUser('self');
        userSessionServiceSpy.getUser.mockReturnValue(current);

        component.deleteElement([current], true);

        expect(userServiceSpy.delete).not.toHaveBeenCalled();
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('youCannotDeleteYourself', NotificationType.WARNING);
    });

    it('should delete users and show success notification', () => {
        const user1 = createUser('u1');
        const user2 = createUser('u2');
        userSessionServiceSpy.getUser.mockReturnValue(createUser('self'));
        userServiceSpy.delete.mockReturnValueOnce(of(user1)).mockReturnValueOnce(of(user2));
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);
        (component as any).confirm = true;

        component.deleteElement([user1, user2], true);

        expect(userServiceSpy.delete).toHaveBeenCalledTimes(2);
        expect((component as any).confirm).toBe(false);
        expect(component.loadData).toHaveBeenCalled();
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('infoAuthenticatedUserDeleted-translated', NotificationType.SUCCESS);
    });

    it('should return user names as comma separated string', () => {
        const value = component.getUserNames([createUser('a'), createUser('b')]);

        expect(value).toBe('a, b');
        expect(component.getUserNames(undefined as unknown as AuthenticatedUser[])).toBe('');
    });

    it('should notify and reload on onSaved', () => {
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);
        (component as any).target = createUser('x');

        component.onSaved(createUser('y'));

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('infoAuthenticatedUserStored', NotificationType.INFO);
        expect(component.loadData).toHaveBeenCalled();
        expect((component as any).target).toBeNull();
    });
});
