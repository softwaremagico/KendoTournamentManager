import type { MockedObject } from "vitest";
import { of, Subject } from 'rxjs';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { TeamService } from '../../services/team.service';
import { GroupService } from '../../services/group.service';
import { GroupLinkService } from '../../services/group-link.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { GroupsUpdatedService } from './tournament-brackets/groups-updated.service';
import { NumberOfWinnersUpdatedService } from '../../services/notifications/number-of-winners-updated.service';
import { RxStompService } from '../../websockets/rx-stomp.service';
import { EnvironmentService } from '../../environment.service';
import { TournamentChangedService } from './tournament-brackets/tournament-changed.service';
import { CsvService } from '../../services/csv-service';
import { MessageService } from '../../services/message.service';
import { TranslocoService } from '@jsverse/transloco';
import { Group } from '../../models/group';
import { Team } from '../../models/team';
import { GroupLink } from '../../models/group-link.model';
import { RbacActivity } from '../../services/rbac/rbac.activity';
import { TournamentBracketsEditorComponent } from './tournament-brackets-editor.component';
import { LoginService } from '../../services/login.service';

describe('TournamentBracketsEditorComponent', () => {
    let component: TournamentBracketsEditorComponent;
    let teamServiceSpy: MockedObject<TeamService>;
    let groupServiceSpy: MockedObject<GroupService>;
    let groupLinkServiceSpy: MockedObject<GroupLinkService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let systemOverloadServiceMock: SystemOverloadService;
    let groupsUpdatedServiceMock: GroupsUpdatedService;
    let numberOfWinnersUpdatedServiceMock: NumberOfWinnersUpdatedService;
    let rxStompServiceSpy: MockedObject<RxStompService>;
    let reconnectedSubject: Subject<void>;
    let environmentServiceSpy: MockedObject<EnvironmentService>;
    let tournamentChangedServiceMock: TournamentChangedService;
    let csvServiceSpy: MockedObject<CsvService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let loginServiceSpy: MockedObject<LoginService>;

    const createTeam = (id: number, name: string): Team => ({
        id,
        name,
        members: []
    } as unknown as Team);

    const createGroup = (id: number, level: number, index: number, teams: Team[] = []): Group => ({
        id,
        level,
        index,
        teams,
        fights: []
    } as unknown as Group);

    beforeEach(() => {
        teamServiceSpy = {
            getFromTournament: vi.fn().mockName("TeamService.getFromTournament")
        } as unknown as MockedObject<TeamService>;
        groupServiceSpy = {
            getFromTournament: vi.fn().mockName("GroupService.getFromTournament"),
            deleteTeamsFromTournament: vi.fn().mockName("GroupService.deleteTeamsFromTournament"),
            addGroup: vi.fn().mockName("GroupService.addGroup"),
            deleteGroup: vi.fn().mockName("GroupService.deleteGroup"),
            addTeamsToGroup: vi.fn().mockName("GroupService.addTeamsToGroup"),
            deleteAllTeamsFromTournament: vi.fn().mockName("GroupService.deleteAllTeamsFromTournament")
        } as unknown as MockedObject<GroupService>;
        groupLinkServiceSpy = {
            getFromTournament: vi.fn().mockName("GroupLinkService.getFromTournament")
        } as unknown as MockedObject<GroupLinkService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        systemOverloadServiceMock = {
            isBusy: new Subject<boolean>()
        } as SystemOverloadService;
        groupsUpdatedServiceMock = {
            areTeamListUpdated: new Subject(),
            areGroupsUpdated: new Subject(),
            areTotalTeamsNumberUpdated: new Subject(),
            areRelationsUpdated: new Subject()
        } as GroupsUpdatedService;
        numberOfWinnersUpdatedServiceMock = {
            numberOfWinners: new Subject<number>()
        } as NumberOfWinnersUpdatedService;
        rxStompServiceSpy = {
            watch: vi.fn().mockName("RxStompService.watch")
        } as unknown as MockedObject<RxStompService>;
        reconnectedSubject = new Subject<void>();
        (rxStompServiceSpy as any).reconnected$ = reconnectedSubject.asObservable();
        environmentServiceSpy = {
            getWebsocketPrefix: vi.fn().mockName("EnvironmentService.getWebsocketPrefix")
        } as unknown as MockedObject<EnvironmentService>;
        tournamentChangedServiceMock = {
            isTournamentChanged: new Subject()
        } as TournamentChangedService;
        csvServiceSpy = {
            addGroupLinks: vi.fn().mockName("CsvService.addGroupLinks")
        } as unknown as MockedObject<CsvService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            errorMessage: vi.fn().mockName("MessageService.errorMessage")
        } as unknown as MockedObject<MessageService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        loginServiceSpy = {
            getTenantId: vi.fn().mockName("LoginService.getTenantId")
        } as unknown as MockedObject<LoginService>;

        environmentServiceSpy.getWebsocketPrefix.mockReturnValue('/ws');
        loginServiceSpy.getTenantId.mockReturnValue(1);
        rxStompServiceSpy.watch.mockReturnValue(of({ body: '{}' } as any));

        component = new TournamentBracketsEditorComponent(teamServiceSpy, groupServiceSpy, groupLinkServiceSpy, rbacServiceSpy, systemOverloadServiceMock, groupsUpdatedServiceMock, numberOfWinnersUpdatedServiceMock, rxStompServiceSpy, environmentServiceSpy, tournamentChangedServiceMock, csvServiceSpy, messageServiceSpy, translocoServiceSpy, loginServiceSpy);

        component.tournament = { id: 1, name: 'Tournament 1' } as any;
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should convert group relations grouped by source level', () => {
        const relations = [
            {
                source: { level: 0, index: 1 },
                destination: { index: 2 },
                winner: 0
            },
            {
                source: { level: 0, index: 3 },
                destination: { index: 4 },
                winner: 1
            }
        ] as unknown as GroupLink[];

        const converted = component.convert(relations);

        expect(converted.get(0)).toHaveLength(2);
        expect(converted.get(0)?.[0]).toEqual({ src: 1, dest: 2, winner: 0 });
        expect(converted.get(0)?.[1]).toEqual({ src: 3, dest: 4, winner: 1 });
    });

    it('should return empty relations map when convert receives undefined', () => {
        const converted = component.convert(undefined as unknown as GroupLink[]);

        expect(converted.size).toBe(0);
    });

    it('should select group and emit when RBAC allows', () => {
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        const group = createGroup(10, 0, 0);
        vi.spyOn(component.editorSelectedGroup, 'emit').mockReturnValue(undefined);

        component.selectGroup(group);

        expect(rbacServiceSpy.isAllowed).toHaveBeenCalledTimes(1);

        expect(rbacServiceSpy.isAllowed).toHaveBeenCalledWith(RbacActivity.SELECT_GROUP);
        expect(component.selectedGroup).toBe(group);
        expect(component.editorSelectedGroup.emit).toHaveBeenCalledTimes(1);
        expect(component.editorSelectedGroup.emit).toHaveBeenCalledWith(group);
    });

    it('should not select group when RBAC does not allow', () => {
        rbacServiceSpy.isAllowed.mockReturnValue(false);
        const group = createGroup(10, 0, 0);
        vi.spyOn(component.editorSelectedGroup, 'emit').mockReturnValue(undefined);

        component.selectGroup(group);

        expect(component.selectedGroup).toBeUndefined();
        expect(component.editorSelectedGroup.emit).not.toHaveBeenCalled();
    });

    it('should remove team and call deleteTeamsFromTournament', () => {
        const beta = createTeam(2, 'Beta');
        const alpha = createTeam(1, 'Alpha');

        component.teamListData.teams = [beta, alpha];
        component.teamListData.filteredTeams = [beta, alpha];
        groupServiceSpy.deleteTeamsFromTournament.mockReturnValue(of({} as any));

        const event = {
            previousContainer: { data: [alpha] },
            container: { data: [] },
            previousIndex: 0,
            currentIndex: 0
        } as unknown as CdkDragDrop<Team[], any>;

        component.removeTeam(event);

        expect(groupServiceSpy.deleteTeamsFromTournament).toHaveBeenCalledTimes(1);

        expect(groupServiceSpy.deleteTeamsFromTournament).toHaveBeenCalledWith(1, component.teamListData.teams);
        expect(component.teamListData.teams.map(t => t.name)).toEqual(['Alpha', 'Beta']);
        expect(component.teamListData.filteredTeams.map(t => t.name)).toEqual(['Alpha', 'Beta']);
    });

    it('should add a level 0 group with index equal to current level 0 count', () => {
        component.groups = [createGroup(1, 0, 0), createGroup(2, 1, 0), createGroup(3, 0, 1)];
        groupServiceSpy.addGroup.mockReturnValue(of(createGroup(4, 0, 2)));
        vi.spyOn(component, 'updateData').mockReturnValue(undefined);

        component.addGroup();

        const sentGroup = vi.mocked(groupServiceSpy.addGroup).mock.lastCall![0] as Group;
        expect(sentGroup.level).toBe(0);
        expect(sentGroup.index).toBe(2);
        expect(sentGroup.tournament).toBe(component.tournament);
        expect(component.updateData).toHaveBeenCalledTimes(1);
        expect(component.updateData).toHaveBeenCalledWith(true, false);
    });

    it('should delete provided group and refresh data', () => {
        const group = createGroup(5, 0, 0);
        groupServiceSpy.deleteGroup.mockReturnValue(of(undefined));
        vi.spyOn(component, 'updateData').mockReturnValue(undefined);

        component.deleteGroup(group);

        expect(groupServiceSpy.deleteGroup).toHaveBeenCalledTimes(1);

        expect(groupServiceSpy.deleteGroup).toHaveBeenCalledWith(group);
        expect(component.updateData).toHaveBeenCalledTimes(1);
        expect(component.updateData).toHaveBeenCalledWith(true, false);
    });

    it('should update groups teams by sending one request per group', () => {
        const g1 = createGroup(1, 0, 0, [createTeam(1, 'A')]);
        const g2 = createGroup(2, 0, 1, [createTeam(2, 'B')]);
        groupServiceSpy.addTeamsToGroup.mockReturnValue(of(createGroup(99, 0, 0)));
        vi.spyOn(component, 'updateData').mockReturnValue(undefined);

        component.updateGroupsTeams([g1, g2]);

        expect(groupServiceSpy.addTeamsToGroup).toHaveBeenCalledTimes(2);
        expect(groupServiceSpy.addTeamsToGroup).toHaveBeenCalledWith(1, g1.teams);
        expect(groupServiceSpy.addTeamsToGroup).toHaveBeenCalledWith(2, g2.teams);
        expect(component.updateData).toHaveBeenCalledTimes(1);
        expect(component.updateData).toHaveBeenCalledWith(true, false);
    });

    it('should remove all teams and notify team list update', () => {
        groupServiceSpy.deleteAllTeamsFromTournament.mockReturnValue(of([]));
        const nextSpy = vi.spyOn(groupsUpdatedServiceMock.areTeamListUpdated, 'next').mockReturnValue(undefined);

        component.removeAllTeams();

        expect(groupServiceSpy.deleteAllTeamsFromTournament).toHaveBeenCalledTimes(1);

        expect(groupServiceSpy.deleteAllTeamsFromTournament).toHaveBeenCalledWith(1);
        expect(nextSpy).toHaveBeenCalledTimes(1);
        expect(nextSpy).toHaveBeenCalledWith([]);
    });

    it('loads teams, groups and relations and emits refreshed editor state', () => {
        const teamA = createTeam(1, 'A');
        const teamB = createTeam(2, 'B');
        const group = createGroup(1, 0, 0, [teamA]);
        const relations = [{
                source: { level: 0, index: 0 }, destination: { index: 1 }, winner: 1
            }] as unknown as GroupLink[];
        teamServiceSpy.getFromTournament.mockReturnValue(of([teamB, teamA]));
        groupServiceSpy.getFromTournament.mockReturnValue(of([group]));
        groupLinkServiceSpy.getFromTournament.mockReturnValue(of(relations));

        vi.spyOn(component.editorGroupsUpdated, 'emit').mockReturnValue(undefined);
        vi.spyOn(component.editorGroupsDisabled, 'emit').mockReturnValue(undefined);
        vi.spyOn(component.editorTeamsLengthUpdated, 'next').mockReturnValue(undefined);

        component.updateData(true, true);

        expect(component.teamListData.teams).toEqual([teamB]);
        expect(component.totalTeams).toBe(2);
        expect(component.groups).toEqual([group]);
        expect(component.editorGroupsDisabled.emit).toHaveBeenCalledWith(true);
        expect(component.editorTeamsLengthUpdated.next).toHaveBeenCalledWith(2);
        expect(component.relations.get(0)?.[0]).toEqual({ src: 0, dest: 1, winner: 1 } as any);
    });

    it('deletes the last level group and distributes teams deterministically', () => {
        const first = createGroup(1, 0, 0);
        const second = createGroup(2, 0, 1);
        component.groups = [first, second];
        component.teamListData.teams = [createTeam(1, 'Beta'), createTeam(2, 'Alpha')];
        vi.spyOn(component, 'updateData').mockReturnValue(undefined);
        groupServiceSpy.deleteGroup.mockReturnValue(of(undefined as any));
        groupServiceSpy.addTeamsToGroup.mockReturnValue(of([] as any));
        teamServiceSpy.getFromTournament.mockReturnValue(of([]));
        groupServiceSpy.getFromTournament.mockReturnValue(of([first, second]));
        groupLinkServiceSpy.getFromTournament.mockReturnValue(of([]));

        component.deleteLast();
        expect(groupServiceSpy.deleteGroup).toHaveBeenCalledWith(second);

        component.sortedGroups();
        expect(first.teams.map(team => team.name)).toEqual(['Alpha']);
        expect(second.teams.map(team => team.name)).toEqual(['Beta']);
        expect(groupServiceSpy.addTeamsToGroup).toHaveBeenCalledTimes(2);
    });

    it('distributes teams randomly, removes all teams and reloads on websocket events', () => {
        const group = createGroup(1, 0, 0);
        component.groups = [group];
        component.teamListData.teams = [createTeam(1, 'Beta'), createTeam(2, 'Alpha')];
        groupServiceSpy.addTeamsToGroup.mockReturnValue(of([] as any));
        groupServiceSpy.deleteAllTeamsFromTournament.mockReturnValue(of([group]));
        teamServiceSpy.getFromTournament.mockReturnValue(of([]));
        groupServiceSpy.getFromTournament.mockReturnValue(of([group]));
        groupLinkServiceSpy.getFromTournament.mockReturnValue(of([]));
        const topics$: Record<string, Subject<any>> = {};
        rxStompServiceSpy.watch.mockImplementation(((topic: string): any => {
            topics$[topic] = new Subject<any>();
            return topics$[topic];
        }) as any);

        component.randomGroups();
        expect(group.teams).toHaveLength(2);

        component.removeAllTeams();
        expect(groupServiceSpy.deleteAllTeamsFromTournament).toHaveBeenCalledWith(1);

        component.ngOnInit();
        localStorage.setItem('session', 'other-session');
        topics$['/ws/tenant/1/groups'].next({ body: JSON.stringify({ topic: 'Group' }) });
        expect(groupServiceSpy.getFromTournament).toHaveBeenCalled();
        component.ngOnDestroy();
    });

    it('reloads groups after a websocket reconnection', () => {
        vi.spyOn(component, 'updateData').mockReturnValue(undefined);

        component.ngOnInit();
        reconnectedSubject.next();

        expect(component.updateData).toHaveBeenCalledTimes(1);

        expect(component.updateData).toHaveBeenCalledWith(false, false);
        component.ngOnDestroy();
    });

    it('should call updateData from handleFileInput after importing links', () => {
        const file = new File(['a,b'], 'links.csv', { type: 'text/csv' });
        const input = document.createElement('input');
        const fileList = {
            length: 1,
            item: (_index: number) => file
        } as unknown as FileList;

        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => fileList
        });

        csvServiceSpy.addGroupLinks.mockReturnValue(of([]));
        vi.spyOn(component, 'updateData').mockReturnValue(undefined);

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(csvServiceSpy.addGroupLinks).toHaveBeenCalledTimes(1);

        expect(csvServiceSpy.addGroupLinks).toHaveBeenCalledWith(file, 1);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('groupLinkStored');
        expect(component.updateData).toHaveBeenCalledTimes(1);
        expect(component.updateData).toHaveBeenCalledWith(true, false);
    });
});
