import type { Mock, MockedObject } from "vitest";
import type {ChangeDetectorRef} from '@angular/core';
import { of, Subject, throwError } from 'rxjs';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { TournamentRolesComponent } from './tournament-roles.component';
import { ParticipantService } from '../../../services/participant.service';
import { RoleService } from '../../../services/role.service';
import { MessageService } from '../../../services/message.service';
import { RbacService } from '../../../services/rbac/rbac.service';
import { FilterResetService } from '../../../services/notifications/filter-reset.service';
import { StatisticsChangedService } from '../../../services/notifications/statistics-changed.service';
import { TeamService } from '../../../services/team.service';
import { Participant } from '../../../models/participant';
import { Role } from '../../../models/role';
import { RoleType } from '../../../models/role-type';
import { Team } from '../../../models/team';

describe('TournamentRolesComponent', () => {
    let component: TournamentRolesComponent;
    let participantServiceSpy: MockedObject<ParticipantService>;
    let roleServiceSpy: MockedObject<RoleService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let filterResetServiceMock: FilterResetService;
    let statisticsChangedServiceMock: StatisticsChangedService;
    let teamServiceSpy: MockedObject<TeamService>;

    const createParticipant = (id: number, name: string, lastname: string, hasAvatar: boolean = false): Participant => ({
        id,
        name,
        lastname,
        idCard: `ID-${id}`,
        hasAvatar,
        locked: false,
        club: { id: 1, name: 'Club 1' } as any
    } as unknown as Participant);

    const createRole = (participant: Participant, roleType: RoleType): Role => ({
        id: participant.id,
        participant,
        roleType
    } as unknown as Role);

    beforeEach(() => {
        participantServiceSpy = {
            getAll: vi.fn().mockName("ParticipantService.getAll")
        } as unknown as MockedObject<ParticipantService>;
        roleServiceSpy = {
            getFromTournamentAndTypes: vi.fn().mockName("RoleService.getFromTournamentAndTypes"),
            add: vi.fn().mockName("RoleService.add"),
            deleteByParticipantAndTournament: vi.fn().mockName("RoleService.deleteByParticipantAndTournament"),
            deleteByParticipantAndTournamentAndRole: vi.fn().mockName("RoleService.deleteByParticipantAndTournamentAndRole"),
            getRolesByTournament: vi.fn().mockName("RoleService.getRolesByTournament")
        } as unknown as MockedObject<RoleService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage")
        } as unknown as MockedObject<MessageService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        filterResetServiceMock = {
            resetFilter: {
                next: vi.fn().mockName('next')
            }
        } as unknown as FilterResetService;
        statisticsChangedServiceMock = {
            areStatisticsChanged: {
                next: vi.fn().mockName('next')
            }
        } as unknown as StatisticsChangedService;
        teamServiceSpy = {
            getFromTournament: vi.fn().mockName("TeamService.getFromTournament")
        } as unknown as MockedObject<TeamService>;

        component = new TournamentRolesComponent(participantServiceSpy, roleServiceSpy, messageServiceSpy, rbacServiceSpy, filterResetServiceMock, statisticsChangedServiceMock, teamServiceSpy, {
            markForCheck: vi.fn().mockName("ChangeDetectorRef.markForCheck"),
            detectChanges: vi.fn().mockName("ChangeDetectorRef.detectChanges")
        } as unknown as ChangeDetectorRef);

        component.tournament = {
            id: 10,
            name: 'Tournament',
            locked: false
        } as any;
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize empty container for role when it does not exist', () => {
        const container = component.getParticipantsContainer(RoleType.REFEREE);

        expect(container).toEqual([]);
        expect(component.participants.get(RoleType.REFEREE)).toBe(container);
    });

    it('should load participants and roles on ngOnInit, set avatars flag and lock competitors in teams', () => {
        const initialUserListData = component.userListData;
        const competitorWithRole = createParticipant(1, 'John', 'Competitor');
        const participantA = createParticipant(2, 'Ana', 'Alpha');
        const participantB = createParticipant(3, 'Zoe', 'Zulu', true);

        participantServiceSpy.getAll.mockReturnValue(of([
            competitorWithRole,
            participantA,
            participantB
        ]));
        roleServiceSpy.getFromTournamentAndTypes.mockReturnValue(of([createRole({ ...competitorWithRole, club: undefined } as any, RoleType.COMPETITOR)]));
        teamServiceSpy.getFromTournament.mockReturnValue(of([
            { members: [competitorWithRole] } as unknown as Team
        ]));

        component.ngOnInit();

        expect(component.participants.get(RoleType.COMPETITOR)).toHaveLength(1);
        expect(component.participants.get(RoleType.COMPETITOR)?.[0].club?.name).toBe('Club 1');
        expect(component.participants.get(RoleType.COMPETITOR)?.[0].locked).toBe(true);
        expect(component.userListData.participants.map(p => p.lastname)).toEqual(['Alpha', 'Zulu']);
        expect(component.showAvatars).toBe(true);
        expect(component.userListData).not.toBe(initialUserListData);
    });

    it('should return undefined in transferCard when source and destination are equal', () => {
        const list = [createParticipant(1, 'A', 'A')];
        const sameContainer = { data: list };
        const event = {
            previousContainer: sameContainer,
            container: sameContainer,
            previousIndex: 0,
            currentIndex: 0
        } as unknown as CdkDragDrop<Participant[], any>;

        expect(component.transferCard(event)).toBeUndefined();
    });

    it('should add role on dropParticipant and remove participant from user lists', () => {
        const participant = createParticipant(1, 'John', 'Doe');
        component.userListData.participants = [participant];
        component.userListData.filteredParticipants = [participant];
        component.participants.set(RoleType.REFEREE, []);
        roleServiceSpy.add.mockReturnValue(of({} as Role));

        const event = {
            previousContainer: { data: [participant] },
            container: { data: component.getParticipantsContainer(RoleType.REFEREE) },
            previousIndex: 0,
            currentIndex: 0
        } as unknown as CdkDragDrop<Participant[], any>;

        component.dropParticipant(event, RoleType.REFEREE);

        expect(roleServiceSpy.add).toHaveBeenCalled();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoRoleStored');
        expect((filterResetServiceMock.resetFilter.next as Mock)).toHaveBeenCalledWith(true);
        expect((statisticsChangedServiceMock.areStatisticsChanged.next as Mock)).toHaveBeenCalledWith(true);
        expect(component.userListData.participants).toEqual([]);
        expect(component.userListData.filteredParticipants).toEqual([]);
    });

    it('should remove only the dragged role and move participant back to user lists', () => {
        const participant = createParticipant(1, 'John', 'Doe');
        component.userListData.participants = [];
        component.userListData.filteredParticipants = [];
        roleServiceSpy.deleteByParticipantAndTournamentAndRole.mockReturnValue(of({} as Role));

        const event = {
            previousContainer: { data: [participant], id: RoleType.REFEREE },
            container: { data: [] },
            previousIndex: 0,
            currentIndex: 0
        } as unknown as CdkDragDrop<Participant[], any>;

        component.removeRole(event);

        expect(roleServiceSpy.deleteByParticipantAndTournamentAndRole)
            .toHaveBeenCalledWith(participant, component.tournament, RoleType.REFEREE);
        expect(roleServiceSpy.deleteByParticipantAndTournament).not.toHaveBeenCalled();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoRoleDeleted');
        expect((statisticsChangedServiceMock.areStatisticsChanged.next as Mock)).toHaveBeenCalledWith(true);
        expect(component.userListData.participants).toContain(participant);
        expect(component.userListData.filteredParticipants).toContain(participant);
    });

    it('should restore both available lists when a dragged role cannot be saved', () => {
        const participant = createParticipant(1, 'John', 'Doe');
        component.userListData.participants = [participant];
        component.userListData.filteredParticipants = [participant];
        const target: Participant[] = [];
        roleServiceSpy.add.mockReturnValue(throwError(() => new Error('HTTP failure')));
        component.dropParticipant({
            previousContainer: { data: component.userListData.filteredParticipants },
            container: { data: target }, previousIndex: 0, currentIndex: 0
        } as unknown as CdkDragDrop<Participant[], any>, RoleType.COMPETITOR);

        expect(target).toEqual([]);
        expect(component.userListData.participants).toEqual([participant]);
        expect(component.userListData.filteredParticipants).toEqual([participant]);
        expect(messageServiceSpy.infoMessage).not.toHaveBeenCalled();
    });

    it('should assign a clicked competitor only once while the request is pending', () => {
        const participant = createParticipant(1, 'John', 'Doe');
        const request = new Subject<Role>();
        component.userListData.participants = [participant];
        component.userListData.filteredParticipants = [participant];
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        roleServiceSpy.add.mockReturnValue(request);

        component.addCompetitor(participant);
        component.addCompetitor(participant);
        expect(roleServiceSpy.add).toHaveBeenCalledTimes(1);
        expect(component.userListData.participants).toContain(participant);
        request.next(createRole(participant, RoleType.COMPETITOR));
        request.complete();

        expect(component.getParticipantsContainer(RoleType.COMPETITOR)).toEqual([participant]);
        expect(component.userListData.participants).toEqual([]);
        expect(statisticsChangedServiceMock.areStatisticsChanged.next).toHaveBeenCalledWith(true);
    });

    it('should preserve available participants after a failed click assignment and allow retry', () => {
        const participant = createParticipant(1, 'John', 'Doe');
        component.userListData.participants = [participant];
        component.userListData.filteredParticipants = [participant];
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        roleServiceSpy.add.mockReturnValue(throwError(() => new Error('HTTP failure')));

        component.addCompetitor(participant);
        expect(component.getParticipantsContainer(RoleType.COMPETITOR)).toEqual([]);
        expect(component.userListData.filteredParticipants).toEqual([participant]);
        roleServiceSpy.add.mockReturnValue(of(createRole(participant, RoleType.COMPETITOR)));
        component.addCompetitor(participant);
        expect(component.getParticipantsContainer(RoleType.COMPETITOR)).toEqual([participant]);
    });

    it('should prevent click assignment without edit permission or in a locked tournament', () => {
        const participant = createParticipant(1, 'John', 'Doe');
        component.userListData.participants = [participant];
        rbacServiceSpy.isAllowed.mockReturnValue(false);
        component.addCompetitor(participant);
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        component.tournament.locked = true;
        component.addCompetitor(participant);
        expect(roleServiceSpy.add).not.toHaveBeenCalled();
    });

    it('should download roles pdf and disable loading flag at the end', () => {
        const blob = new Blob(['pdf-content'], { type: 'application/pdf' });
        const anchorMock = {
            href: '',
            download: '',
            click: vi.fn().mockName('click')
        } as unknown as HTMLAnchorElement;

        roleServiceSpy.getRolesByTournament.mockReturnValue(of(blob));
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:mock-url');
        vi.spyOn(document, 'createElement').mockReturnValue(anchorMock as any);

        component.downloadPDF();

        expect(roleServiceSpy.getRolesByTournament).toHaveBeenCalledTimes(1);

        expect(roleServiceSpy.getRolesByTournament).toHaveBeenCalledWith(10);
        expect(window.URL.createObjectURL).toHaveBeenCalled();
        expect(anchorMock.download).toBe('Role List - Tournament.pdf');
        expect((anchorMock.click as Mock)).toHaveBeenCalled();
        expect(component.loadingGlobal).toBe(false);
    });

    it('should count role participants and return 0 for missing role', () => {
        component.participants.set(RoleType.ORGANIZER, [createParticipant(1, 'A', 'A')]);

        expect(component.countRole(RoleType.ORGANIZER)).toBe(1);
        expect(component.countRole(RoleType.PRESS)).toBe(0);
    });
});
