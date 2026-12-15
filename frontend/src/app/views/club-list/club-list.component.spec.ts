import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { ChangeDetectorRef } from '@angular/core';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { ClubListComponent } from './club-list.component';
import { ClubService } from '../../services/club.service';
import { TranslocoService } from '@jsverse/transloco';
import { RbacService } from '../../services/rbac/rbac.service';
import { DatePipe } from '@angular/common';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { Club } from '../../models/club';

describe('ClubListComponent', () => {
    let component: ClubListComponent;
    let clubServiceSpy: MockedObject<ClubService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let systemOverloadServiceSpy: MockedObject<SystemOverloadService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let datePipeSpy: MockedObject<DatePipe>;

    const testClub: Club = {
        id: 1,
        name: 'Kendo Club A',
        country: 'Spain',
        city: 'Madrid',
        address: 'Calle Principal 123',
        email: 'club@example.com',
        phone: '+34123456789',
        web: 'www.club.com'
    } as Club;

    const testClub2: Club = {
        id: 2,
        name: 'Kendo Club B',
        country: 'France',
        city: 'Paris',
        address: 'Rue de la Paix 456',
        email: 'club2@example.com',
        phone: '+33123456789',
        web: 'www.club2.com'
    } as Club;

    beforeEach(async () => {
        clubServiceSpy = {
            getAll: vi.fn().mockName("ClubService.getAll"),
            delete: vi.fn().mockName("ClubService.delete")
        } as unknown as MockedObject<ClubService>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate"),
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        systemOverloadServiceSpy = {
            isTransactionalBusy: { next: vi.fn().mockName('next') }
        } as unknown as MockedObject<SystemOverloadService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        datePipeSpy = {
            transform: vi.fn().mockName("DatePipe.transform")
        } as unknown as MockedObject<DatePipe>;

        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));
        translocoServiceSpy.translate.mockReturnValue('translated');
        datePipeSpy.transform.mockReturnValue('01/01/2024');
        rbacServiceSpy.isAllowed.mockReturnValue(true);

        component = new ClubListComponent(clubServiceSpy, translocoServiceSpy, rbacServiceSpy, datePipeSpy, systemOverloadServiceSpy, biitSnackbarServiceSpy, {
            markForCheck: vi.fn().mockName("ChangeDetectorRef.markForCheck")
        } as unknown as ChangeDetectorRef);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize columns with transloco values in ngAfterViewInit', () => {
        clubServiceSpy.getAll.mockReturnValue(of([]));
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));

        component.ngAfterViewInit();

        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('id');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('name');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('country');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('city');
        expect((component as any).columns.length).toBeGreaterThan(0);
    });

    it('should call loadData after columns are initialized', () => {
        clubServiceSpy.getAll.mockReturnValue(of([]));
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);

        component.ngAfterViewInit();

        expect(component.loadData).toHaveBeenCalled();
    });

    it('should set busy flag and load clubs in loadData', () => {
        clubServiceSpy.getAll.mockReturnValue(of([testClub, testClub2]));

        component.loadData();

        expect(systemOverloadServiceSpy.isTransactionalBusy.next).toHaveBeenCalledWith(true);
        expect((component as any).clubs).toHaveLength(2);
    });

    it('should clone clubs in loadData', () => {
        clubServiceSpy.getAll.mockReturnValue(of([testClub]));
        vi.spyOn(Club, 'clone');

        component.loadData();

        expect((component as any).clubs).toHaveLength(1);
    });

    it('should set loading flag to false after loadData completes', async () => {
        clubServiceSpy.getAll.mockReturnValue(of([testClub]));

        component.loadData();

        await new Promise<void>(resolve => setTimeout(resolve, 100));
            expect((component as any).loading).toBe(false);
            expect(systemOverloadServiceSpy.isTransactionalBusy.next).toHaveBeenCalledWith(false);
    });

    it('should create new club when addElement is called', () => {
        (component as any).addElement();

        expect((component as any).target).toBeTruthy();
        expect((component as any).target.id).toBeUndefined();
    });

    it('should set target club when editElement is called', () => {
        (component as any).editElement(testClub);

        expect((component as any).target).toEqual(testClub);
    });

    it('should delete multiple clubs and reload data on success', () => {
        clubServiceSpy.getAll.mockReturnValue(of([]));
        clubServiceSpy.delete.mockReturnValueOnce(of(testClub)).mockReturnValueOnce(of(testClub2));
        translocoServiceSpy.selectTranslate.mockReturnValue(of('Club deleted'));

        component.loadData();
        (component as any).deleteElements([testClub, testClub2]);

        expect(clubServiceSpy.delete).toHaveBeenCalledTimes(2);
        expect((component as any).confirmDelete).toBe(false);
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('Club deleted', NotificationType.SUCCESS);
    });

    it('should not delete clubs when list is empty', () => {
        (component as any).deleteElements(null);

        expect(clubServiceSpy.delete).not.toHaveBeenCalled();
    });

    it('should reload data and clear target on onSaved', () => {
        clubServiceSpy.getAll.mockReturnValue(of([]));
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);

        (component as any).onSaved(testClub);

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated', NotificationType.INFO);
        expect(component.loadData).toHaveBeenCalled();
        expect((component as any).target).toBeNull();
    });

    it('should format club names correctly in getClubNames', () => {
        const names = (component as any).getClubNames([testClub, testClub2]);

        expect(names).toBe('Kendo Club A, Kendo Club B');
    });

    it('should return empty string when clubs list is null in getClubNames', () => {
        const names = (component as any).getClubNames(null);

        expect(names).toBe('');
    });

    it('should return empty string when clubs list is empty in getClubNames', () => {
        const names = (component as any).getClubNames([]);

        expect(names).toBe('');
    });
});
