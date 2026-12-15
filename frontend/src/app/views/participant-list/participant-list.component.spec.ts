import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { ChangeDetectorRef } from '@angular/core';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { ParticipantListComponent } from './participant-list.component';
import { ParticipantService } from '../../services/participant.service';
import { ClubService } from '../../services/club.service';
import { TranslocoService } from '@jsverse/transloco';
import { RbacService } from '../../services/rbac/rbac.service';
import { Router } from '@angular/router';
import { UserSessionService } from '../../services/user-session.service';
import { DatePipe } from '@angular/common';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { ClubNamePipe } from '../../pipes/visualization/club-name-pipe';
import { Participant } from '../../models/participant';
import { Club } from '../../models/club';

describe('ParticipantListComponent', () => {
    let component: ParticipantListComponent;
    let participantServiceSpy: MockedObject<ParticipantService>;
    let clubServiceSpy: MockedObject<ClubService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let routerSpy: MockedObject<Router>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let systemOverloadServiceSpy: MockedObject<SystemOverloadService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let datePipeSpy: MockedObject<DatePipe>;
    let clubNamePipeSpy: MockedObject<ClubNamePipe>;

    const testClub: Club = {
        id: 1,
        name: 'Kendo Club A'
    } as Club;

    const testParticipant: Participant = {
        id: 1,
        name: 'John',
        lastname: 'Doe',
        idCard: 'ABC123',
        club: testClub
    } as Participant;

    const testParticipant2: Participant = {
        id: 2,
        name: 'Jane',
        lastname: 'Smith',
        idCard: 'XYZ789',
        club: testClub
    } as Participant;

    beforeEach(async () => {
        participantServiceSpy = {
            getAll: vi.fn().mockName("ParticipantService.getAll"),
            delete: vi.fn().mockName("ParticipantService.delete")
        } as unknown as MockedObject<ParticipantService>;
        clubServiceSpy = {
            getAll: vi.fn().mockName("ClubService.getAll")
        } as unknown as MockedObject<ClubService>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate"),
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        userSessionServiceSpy = {
            setSelectedParticipant: vi.fn().mockName("UserSessionService.setSelectedParticipant")
        } as unknown as MockedObject<UserSessionService>;
        systemOverloadServiceSpy = {
            isTransactionalBusy: { next: vi.fn().mockName('next') }
        } as unknown as MockedObject<SystemOverloadService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        datePipeSpy = {
            transform: vi.fn().mockName("DatePipe.transform")
        } as unknown as MockedObject<DatePipe>;
        clubNamePipeSpy = {
            transform: vi.fn().mockName("ClubNamePipe.transform")
        } as unknown as MockedObject<ClubNamePipe>;

        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));
        translocoServiceSpy.translate.mockReturnValue('translated');
        datePipeSpy.transform.mockReturnValue('01/01/2024');
        clubNamePipeSpy.transform.mockReturnValue('Club A');
        rbacServiceSpy.isAllowed.mockReturnValue(true);

        component = new ParticipantListComponent(routerSpy, userSessionServiceSpy, participantServiceSpy, clubServiceSpy, translocoServiceSpy, rbacServiceSpy, datePipeSpy, clubNamePipeSpy, systemOverloadServiceSpy, biitSnackbarServiceSpy, {
            markForCheck: vi.fn().mockName("ChangeDetectorRef.markForCheck")
        } as unknown as ChangeDetectorRef);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize columns with transloco values in ngAfterViewInit', () => {
        participantServiceSpy.getAll.mockReturnValue(of([]));
        clubServiceSpy.getAll.mockReturnValue(of([]));

        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));

        component.ngAfterViewInit();

        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('id');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('idCard');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('name');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('lastname');
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('club');
        expect((component as any).columns.length).toBeGreaterThan(0);
    });

    it('should set busy flag and load clubs in ngAfterViewInit', () => {
        participantServiceSpy.getAll.mockReturnValue(of([]));
        clubServiceSpy.getAll.mockReturnValue(of([testClub]));

        component.ngAfterViewInit();

        expect(systemOverloadServiceSpy.isTransactionalBusy.next).toHaveBeenCalledWith(true);
        expect((component as any).clubs).toEqual([testClub]);
    });

    it('should load participants and map them to cloned instances', () => {
        participantServiceSpy.getAll.mockReturnValue(of([testParticipant, testParticipant2]));
        clubServiceSpy.getAll.mockReturnValue(of([]));
        vi.spyOn(Participant, 'clone');

        component.ngAfterViewInit();

        expect(participantServiceSpy.getAll).toHaveBeenCalled();
        expect((component as any).participants).toHaveLength(2);
    });

    it('should sort clubs by name in loadData', () => {
        const club1: Club = { id: 1, name: 'Zulu Club' } as Club;
        const club2: Club = { id: 2, name: 'Alpha Club' } as Club;
        const club3: Club = { id: 3, name: 'Beta Club' } as Club;

        clubServiceSpy.getAll.mockReturnValue(of([club1, club2, club3]));
        participantServiceSpy.getAll.mockReturnValue(of([]));

        component.ngAfterViewInit();

        expect((component as any).clubs[0].name).toBe('Alpha Club');
        expect((component as any).clubs[1].name).toBe('Beta Club');
        expect((component as any).clubs[2].name).toBe('Zulu Club');
    });

    it('should set loading flag to false after loadData completes', async () => {
        participantServiceSpy.getAll.mockReturnValue(of([testParticipant]));
        clubServiceSpy.getAll.mockReturnValue(of([]));

        component.ngAfterViewInit();

        await new Promise<void>(resolve => setTimeout(resolve, 100));
            expect((component as any).loading).toBe(false);
            expect(systemOverloadServiceSpy.isTransactionalBusy.next).toHaveBeenCalledWith(false);
    });

    it('should create new participant when addElement is called', () => {
        component.ngAfterViewInit.bind(component);
        (component as any).addElement();

        expect((component as any).target).toBeTruthy();
        expect((component as any).target.id).toBeUndefined();
    });

    it('should set target participant when editElement is called', () => {
        component.ngAfterViewInit.bind(component);
        (component as any).editElement(testParticipant);

        expect((component as any).target).toEqual(testParticipant);
    });

    it('should delete multiple participants and reload data on success', () => {
        participantServiceSpy.getAll.mockReturnValue(of([]));
        participantServiceSpy.delete.mockReturnValueOnce(of(testParticipant)).mockReturnValueOnce(of(testParticipant2));
        clubServiceSpy.getAll.mockReturnValue(of([]));
        translocoServiceSpy.translate.mockReturnValue('Participants deleted');

        component.ngAfterViewInit();
        (component as any).deleteElements([testParticipant, testParticipant2]);

        expect(participantServiceSpy.delete).toHaveBeenCalledTimes(2);
        expect((component as any).confirmDelete).toBe(false);
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('Participants deleted', NotificationType.SUCCESS);
    });

    it('should not delete participants when list is empty', () => {
        component.ngAfterViewInit.bind(component);
        (component as any).deleteElements(null);

        expect(participantServiceSpy.delete).not.toHaveBeenCalled();
    });

    it('should open statistics and navigate with participant id', () => {
        component.ngAfterViewInit.bind(component);
        (component as any).openStatistics(testParticipant);

        expect(userSessionServiceSpy.setSelectedParticipant).toHaveBeenCalledWith('1');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/participants/statistics'], { state: { participantId: 1 } });
    });

    it('should not navigate when participant is null in openStatistics', () => {
        component.ngAfterViewInit.bind(component);
        (component as any).openStatistics(null);

        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('should reload data and clear target on onSaved', () => {
        participantServiceSpy.getAll.mockReturnValue(of([]));
        clubServiceSpy.getAll.mockReturnValue(of([]));

        component.ngAfterViewInit();
        (component as any).onSaved(testParticipant);

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated', NotificationType.INFO);
        expect((component as any).target).toBeNull();
    });

    it('should format participant names correctly in getParticipantNames', () => {
        const names = (component as any).getParticipantNames([testParticipant, testParticipant2]);

        expect(names).toBe('John Doe, Jane Smith');
    });

    it('should return empty string when participants list is null in getParticipantNames', () => {
        const names = (component as any).getParticipantNames(null);

        expect(names).toBe('');
    });

    it('should return empty string when participants list is empty in getParticipantNames', () => {
        const names = (component as any).getParticipantNames([]);

        expect(names).toBe('');
    });
});
