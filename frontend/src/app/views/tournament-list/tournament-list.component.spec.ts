import type { Mock, MockedObject } from "vitest";
import { of } from 'rxjs';
import { ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { TournamentListComponent } from './tournament-list.component';
import { UserSessionService } from '../../services/user-session.service';
import { TournamentService } from '../../services/tournament.service';
import { RankingService } from '../../services/ranking.service';
import { MessageService } from '../../services/message.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { AchievementsService } from '../../services/achievements.service';
import { TranslocoService } from '@jsverse/transloco';
import { TableColumnTranslationPipe } from '../../pipes/visualization/table-column-translation-pipe';
import { Tournament } from '../../models/tournament';
import { TournamentScore } from '../../models/tournament-score.model';
import { RoleType } from '../../models/role-type';

describe('TournamentListComponent', () => {
    let component: TournamentListComponent;
    let routerSpy: MockedObject<Router>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let tournamentServiceSpy: MockedObject<TournamentService>;
    let rankingServiceSpy: MockedObject<RankingService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let systemOverloadServiceMock: SystemOverloadService;
    let achievementsServiceSpy: MockedObject<AchievementsService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let datePipe: DatePipe;
    let tableColumnTranslationPipeSpy: MockedObject<TableColumnTranslationPipe>;

    const buildTournament = (id: number, createdAt: string): Tournament => {
        const t = new Tournament();
        t.id = id;
        t.name = `Tournament ${id}`;
        t.type = undefined as any;
        t.tournamentScore = new TournamentScore();
        t.shiaijos = 2;
        t.teamSize = 3;
        t.duelsDuration = 180;
        t.locked = false;
        t.createdAt = new Date(createdAt);
        t.updatedAt = new Date(createdAt);
        return t;
    };

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        userSessionServiceSpy = {
            setSelectedTournament: vi.fn().mockName("UserSessionService.setSelectedTournament")
        } as unknown as MockedObject<UserSessionService>;
        tournamentServiceSpy = {
            getAll: vi.fn().mockName("TournamentService.getAll"),
            delete: vi.fn().mockName("TournamentService.delete"),
            update: vi.fn().mockName("TournamentService.update"),
            clone: vi.fn().mockName("TournamentService.clone"),
            getAccreditations: vi.fn().mockName("TournamentService.getAccreditations"),
            getDiplomas: vi.fn().mockName("TournamentService.getDiplomas")
        } as unknown as MockedObject<TournamentService>;
        rankingServiceSpy = {
            getTournamentSummaryAsHtml: vi.fn().mockName("RankingService.getTournamentSummaryAsHtml"),
            getAllListAsZip: vi.fn().mockName("RankingService.getAllListAsZip")
        } as unknown as MockedObject<RankingService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        achievementsServiceSpy = {
            regenerateTournamentAchievements: vi.fn().mockName("AchievementsService.regenerateTournamentAchievements")
        } as unknown as MockedObject<AchievementsService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate"),
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
        } as unknown as MockedObject<TranslocoService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        tableColumnTranslationPipeSpy = {
            transform: vi.fn().mockName("TableColumnTranslationPipe.transform")
        } as unknown as MockedObject<TableColumnTranslationPipe>;

        systemOverloadServiceMock = {
            isTransactionalBusy: { next: vi.fn().mockName('next') }
        } as unknown as SystemOverloadService;

        datePipe = new DatePipe('en-US');

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        translocoServiceSpy.translate.mockReturnValue('translated');
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));
        tournamentServiceSpy.getAll.mockReturnValue(of([]));
        rankingServiceSpy.getTournamentSummaryAsHtml.mockReturnValue(of(new Blob(['txt'])) as any);
        rankingServiceSpy.getAllListAsZip.mockReturnValue(of(new Blob(['zip'])) as any);
        tournamentServiceSpy.getAccreditations.mockReturnValue(of(new Blob(['pdf'])) as any);
        tournamentServiceSpy.getDiplomas.mockReturnValue(of(new Blob(['pdf'])) as any);
        achievementsServiceSpy.regenerateTournamentAchievements.mockReturnValue(of({}) as any);

        component = new TournamentListComponent(routerSpy, userSessionServiceSpy, tournamentServiceSpy, rankingServiceSpy, messageServiceSpy, rbacServiceSpy, systemOverloadServiceMock, achievementsServiceSpy, translocoServiceSpy, datePipe, biitSnackbarServiceSpy, tableColumnTranslationPipeSpy, {
            markForCheck: vi.fn().mockName("ChangeDetectorRef.markForCheck")
        } as unknown as ChangeDetectorRef);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load and sort tournaments by createdAt descending', () => {
        const oldTournament = buildTournament(1, '2024-01-01');
        const newTournament = buildTournament(2, '2024-06-01');
        tournamentServiceSpy.getAll.mockReturnValue(of([oldTournament, newTournament]));

        component.loadData();

        expect((systemOverloadServiceMock.isTransactionalBusy.next as Mock)).toHaveBeenCalledWith(true);
        expect((component as any).tournaments[0].id).toBe(2);
        expect((component as any).tournaments[1].id).toBe(1);
        expect((systemOverloadServiceMock.isTransactionalBusy.next as Mock)).toHaveBeenCalledWith(false);
    });

    it('should set defaults on addElement', () => {
        component.addElement();

        expect((component as any).target).toBeTruthy();
        expect((component as any).target.duelsDuration).toBe(Tournament.DEFAULT_DUELS_DURATION);
        expect((component as any).target.type).toBe(Tournament.DEFAULT_TYPE);
        expect((component as any).target.shiaijos).toBe(Tournament.DEFAULT_SHIAIJOS);
        expect((component as any).target.teamSize).toBe(Tournament.DEFAULT_TEAM_SIZE);
    });

    it('should set target and selected tournament on editElement', () => {
        const tournament = buildTournament(10, '2024-01-01');

        component.editElement(tournament);

        expect((component as any).target).toBe(tournament);
        expect(userSessionServiceSpy.setSelectedTournament).toHaveBeenCalledWith('10');
    });

    it('should open the tournament images popup for a saved tournament', () => {
        const tournament = buildTournament(12, '2024-01-01');
        expect((component as any).addPhoto).toBe(false);

        component.openImages(tournament);

        expect((component as any).addPhoto).toBe(true);
    });

    it('should not open the tournament images popup without a saved tournament', () => {
        const unsavedTournament = new Tournament();
        (component as any).addPhoto = false;

        component.openImages();
        component.openImages(unsavedTournament);

        expect((component as any).addPhoto).toBe(false);
    });

    it('should delete tournaments and show success notification', () => {
        const t1 = buildTournament(1, '2024-01-01');
        const t2 = buildTournament(2, '2024-01-02');
        tournamentServiceSpy.delete.mockReturnValueOnce(of(t1)).mockReturnValueOnce(of(t2));
        translocoServiceSpy.translate.mockReturnValue('deleted');
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);

        component.deleteElements([t1, t2]);

        expect(tournamentServiceSpy.delete).toHaveBeenCalledTimes(2);
        expect(component.loadData).toHaveBeenCalled();
        expect((component as any).confirmDelete).toBe(false);
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('deleted', NotificationType.SUCCESS);
    });

    it('should open fights for tournament', () => {
        const tournament = buildTournament(7, '2024-01-01');

        component.openFights(tournament);

        expect(userSessionServiceSpy.setSelectedTournament).toHaveBeenCalledWith('7');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/tournaments/fights'], { state: { tournamentId: 7 } });
    });

    it('should open statistics for tournament', () => {
        const tournament = buildTournament(8, '2024-01-01');

        component.openStatistics(tournament);

        expect(userSessionServiceSpy.setSelectedTournament).toHaveBeenCalledWith('8');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/tournaments/statistics'], { state: { tournamentId: 8 } });
    });

    it('should clone tournament and close confirmClone', () => {
        const tournament = buildTournament(9, '2024-01-01');
        tournamentServiceSpy.clone.mockReturnValue(of(tournament));
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);

        component.cloneElement(tournament);

        expect(tournamentServiceSpy.clone).toHaveBeenCalledWith(9);
        expect(component.loadData).toHaveBeenCalled();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoTournamentStored');
        expect((component as any).confirmClone).toBe(false);
    });

    it('should update tournament lock and notify', () => {
        const tournament = buildTournament(3, '2024-01-01');
        tournament.locked = false;
        tournamentServiceSpy.update.mockReturnValue(of(tournament));
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);

        component.lockElement(tournament, true);

        expect(achievementsServiceSpy.regenerateTournamentAchievements).toHaveBeenCalledWith(3);
        expect(tournamentServiceSpy.update).toHaveBeenCalled();
        expect(component.loadData).toHaveBeenCalled();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoTournamentUpdated');
    });

    it('should set selected tournament when exactly one selected', () => {
        const tournament = buildTournament(11, '2024-01-01');

        component.selectTournaments([tournament]);

        expect(userSessionServiceSpy.setSelectedTournament).toHaveBeenCalledWith('11');
    });

    it('should clear selected tournament when none or many selected', () => {
        const t1 = buildTournament(1, '2024-01-01');
        const t2 = buildTournament(2, '2024-01-02');

        component.selectTournaments([]);
        component.selectTournaments([t1, t2]);

        expect(userSessionServiceSpy.setSelectedTournament).toHaveBeenCalledWith(undefined);
    });

    it('should return joined tournament names', () => {
        const t1 = buildTournament(1, '2024-01-01');
        const t2 = buildTournament(2, '2024-01-02');

        expect(component.getTournamentNames([t1, t2])).toBe('Tournament 1, Tournament 2');
        expect(component.getTournamentNames(undefined as any)).toBe('');
    });

    it('should show notification and clear target on onSaved', () => {
        const t = buildTournament(1, '2024-01-01');
        vi.spyOn(component, 'loadData').mockReturnValue(undefined);
        (component as any).target = t;

        component.onSaved(t);

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated', NotificationType.INFO);
        expect(component.loadData).toHaveBeenCalledWith(t);
        expect((component as any).target).toBeNull();
    });

    it('should request files for download methods when tournament has id', () => {
        const t = buildTournament(4, '2024-01-01');
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:url');
        const anchor = { click: vi.fn().mockName('click') } as any;
        vi.spyOn(document, 'createElement').mockReturnValue(anchor);

        component.downloadBlogCode(t);
        component.downloadZip(t);
        component.downloadAccreditations({ tournament: t, roles: [RoleType.COMPETITOR], newOnes: false });
        component.downloadDiplomas({ tournament: t, roles: [RoleType.COMPETITOR], newOnes: true });

        expect(rankingServiceSpy.getTournamentSummaryAsHtml).toHaveBeenCalledWith(4);
        expect(rankingServiceSpy.getAllListAsZip).toHaveBeenCalledWith(4);
        expect(tournamentServiceSpy.getAccreditations).toHaveBeenCalledWith(4, false, [RoleType.COMPETITOR]);
        expect(tournamentServiceSpy.getDiplomas).toHaveBeenCalledWith(4, true, [RoleType.COMPETITOR]);
        expect(anchor.click).toHaveBeenCalled();
    });
});
