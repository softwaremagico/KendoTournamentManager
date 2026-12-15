import type { MockedObject } from "vitest";
import { ChangeDetectorRef } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';
import { MessageService } from '../../services/message.service';
import { UserRoles } from '../../services/rbac/user-roles';
import { Tenant, TenantService } from '../../services/tenant.service';
import { UserSessionService } from '../../services/user-session.service';
import { TenantListComponent } from './tenant-list.component';

describe('TenantListComponent', () => {
    let tenants: MockedObject<TenantService>;
    let session: MockedObject<UserSessionService>;
    let messages: MockedObject<MessageService>;
    let cdr: MockedObject<ChangeDetectorRef>;
    let component: TenantListComponent;
    const tenant: Tenant = { id: 7, name: 'Kendo', active: true };

    beforeEach(() => {
        tenants = {
            getAll: vi.fn().mockName("TenantService.getAll"),
            create: vi.fn().mockName("TenantService.create"),
            update: vi.fn().mockName("TenantService.update"),
            delete: vi.fn().mockName("TenantService.delete"),
            getUsers: vi.fn().mockName("TenantService.getUsers"),
            assignUsers: vi.fn().mockName("TenantService.assignUsers"),
            unassignUsers: vi.fn().mockName("TenantService.unassignUsers")
        } as unknown as MockedObject<TenantService>;
        tenants.getAll.mockReturnValue(of([tenant]));
        session = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        const translate = {
            translate: vi.fn().mockName("TranslocoService.translate")
        };
        translate.translate.mockImplementation((key: string) => key);
        cdr = {
            detectChanges: vi.fn().mockName("ChangeDetectorRef.detectChanges"),
            markForCheck: vi.fn().mockName("ChangeDetectorRef.markForCheck")
        } as unknown as MockedObject<ChangeDetectorRef>;
        messages = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;
        component = new TenantListComponent(tenants, session, translate as unknown as TranslocoService, cdr, messages);
        component.assignedCell = { first: undefined } as any;
    });

    it('does not load tenants for a non-super-admin', () => {
        session.getUser.mockReturnValue(undefined);
        component.ngOnInit();
        expect(component.error).toBe('tenantAdministrationDenied');
        expect(tenants.getAll).not.toHaveBeenCalled();
    });

    it('loads tenants and builds columns for a super-admin', () => {
        session.getUser.mockReturnValue({ roles: [UserRoles.SUPER_ADMIN] } as any);
        component.ngOnInit();
        component.ngAfterViewInit();
        expect(tenants.getAll).toHaveBeenCalled();
        expect(component.tenants).toEqual([tenant]);
        expect(component.columns).toHaveLength(2);
        expect(component.userColumns).toHaveLength(4);
        expect(cdr.detectChanges).toHaveBeenCalled();
    });

    it('creates, edits and deletes a tenant and reloads the list', () => {
        tenants.create.mockReturnValue(of(tenant));
        tenants.update.mockReturnValue(of(tenant));
        tenants.delete.mockReturnValue(of(undefined));
        component.openCreate();
        expect(component.createPopup).toBe(true);
        component.request.tenant = 'Kendo';
        component.create();
        expect(tenants.create).toHaveBeenCalled();
        expect(component.createPopup).toBe(false);
        component.openEdit(tenant);
        expect(component.target).toEqual(tenant);
        expect(component.target).not.toBe(tenant);
        component.save(tenant);
        expect(component.editPopup).toBe(false);
        component.openDelete(tenant);
        expect(component.confirmDelete).toBe(true);
        component.delete(tenant);
        expect(tenants.delete).toHaveBeenCalledWith(7);
        expect(component.confirmDelete).toBe(false);
        expect(tenants.getAll).toHaveBeenCalledTimes(3);
    });

    it('reports a failed tenant update', () => {
        tenants.update.mockReturnValue(throwError(() => new Error('offline')));
        component.save(tenant);
        expect(component.error).toBe('storeDataError');
    });

    it('reports translated errors when loading, creating or deleting tenants fails', () => {
        session.getUser.mockReturnValue({ roles: [UserRoles.SUPER_ADMIN] } as any);
        tenants.getAll.mockReturnValue(throwError(() => new Error('offline')));
        component.ngOnInit();
        expect(component.error).toBe('genericError');

        tenants.create.mockReturnValue(throwError(() => new Error('offline')));
        component.create();
        expect(component.error).toBe('storeDataError');

        tenants.delete.mockReturnValue(throwError(() => new Error('offline')));
        component.delete(tenant);
        expect(component.error).toBe('deleteDataError');
    });

    it('reports translated errors when loading or assigning users fails', () => {
        tenants.getUsers.mockReturnValue(throwError(() => new Error('offline')));
        component.openUsers(tenant);
        expect(component.error).toBe('genericError');

        tenants.assignUsers.mockReturnValue(throwError(() => new Error('offline')));
        component.assignUsers([{ username: 'aki', assigned: false } as any]);
        expect(component.error).toBe('storeDataError');
    });

    it('reports the server message or a translated fallback when unassigning fails', () => {
        tenants.getUsers.mockReturnValue(of([]));
        component.openUsers(tenant);
        const user = { username: 'aki', assigned: true } as any;
        tenants.unassignUsers.mockReturnValue(throwError(() => ({ error: { message: 'denied' } })));
        component.unassignUsers([user]);
        expect(messages.warningMessage).toHaveBeenCalledWith('denied');

        tenants.unassignUsers.mockReturnValue(throwError(() => ({ error: {} })));
        component.unassignUsers([user]);
        expect(messages.warningMessage).toHaveBeenCalledWith('storeDataError');
    });

    it('deduplicates users and updates tenant membership', () => {
        tenants.getUsers.mockReturnValue(of([
            { username: 'aki', tenantId: 1 },
            { username: 'aki', tenantId: 7 },
            { username: 'bea', tenantId: 1 }
        ] as any));
        tenants.assignUsers.mockReturnValue(of(undefined));
        tenants.unassignUsers.mockReturnValue(of(undefined));
        component.openUsers(tenant);
        expect(component.users.map(user => user.username)).toEqual(['aki', 'bea']);
        expect(component.users.map(user => user.assigned)).toEqual([true, false]);
        component.assignUsers(component.users);
        expect(tenants.assignUsers).toHaveBeenCalledWith(7, ['bea']);
        component.unassignUsers(component.users);
        expect(tenants.unassignUsers).toHaveBeenCalledWith(7, ['aki', 'bea']);
        expect(messages.infoMessage).toHaveBeenCalledWith('tenantUsersUnassigned');
    });
});
