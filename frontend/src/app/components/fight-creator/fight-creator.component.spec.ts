import type { MockedObject } from "vitest";
import { of, Subject } from 'rxjs';
import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { FightCreator } from './fight-creator.component';
import { TeamService } from '../../services/team.service';
import { FightService } from '../../services/fight.service';
import { GroupService } from '../../services/group.service';
import { MessageService } from '../../services/message.service';
import { GroupUpdatedService } from '../../services/notifications/group-updated.service';
import { Team } from '../../models/team';
import { Fight } from '../../models/fight';
import { Group } from '../../models/group';

describe('FightCreator', () => {
    let component: FightCreator;
    let teamServiceSpy: MockedObject<TeamService>;
    let fightServiceSpy: MockedObject<FightService>;
    let groupServiceSpy: MockedObject<GroupService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let groupUpdatedServiceMock: GroupUpdatedService;

    const createTeam = (name: string): Team => ({ name, members: [] } as unknown as Team);

    const createFight = (id: number, team1?: Team, team2?: Team): Fight => ({
        id,
        team1,
        team2,
        duels: []
    } as unknown as Fight);

    beforeEach(() => {
        teamServiceSpy = {
            getRemainingFromTournament: vi.fn().mockName("TeamService.getRemainingFromTournament")
        } as unknown as MockedObject<TeamService>;
        fightServiceSpy = {
            generateDuels: vi.fn().mockName("FightService.generateDuels"),
            deleteById: vi.fn().mockName("FightService.deleteById")
        } as unknown as MockedObject<FightService>;
        fightServiceSpy.deleteById.mockReturnValue(of(1));
        groupServiceSpy = {
            update: vi.fn().mockName("GroupService.update")
        } as unknown as MockedObject<GroupService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage")
        } as unknown as MockedObject<MessageService>;
        groupUpdatedServiceMock = {
            isGroupUpdated: new Subject<Group>()
        } as GroupUpdatedService;

        component = new FightCreator(teamServiceSpy, fightServiceSpy, groupServiceSpy, messageServiceSpy, groupUpdatedServiceMock);

        component.tournament = { id: 1, name: 'T1' } as any;
        component.fight = createFight(1);
        component.group = {
            id: 10,
            fights: []
        } as unknown as Group;
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load and sort teams by name on getTeams', () => {
        const zeta = createTeam('Zeta');
        const alpha = createTeam('Alpha');
        teamServiceSpy.getRemainingFromTournament.mockReturnValue(of([zeta, alpha]));

        component.getTeams();

        expect(teamServiceSpy.getRemainingFromTournament).toHaveBeenCalledTimes(1);

        expect(teamServiceSpy.getRemainingFromTournament).toHaveBeenCalledWith(component.tournament);
        expect(component.teamListData.teams.map(t => t.name)).toEqual(['Alpha', 'Zeta']);
        expect(component.teamListData.filteredTeams.map(t => t.name)).toEqual(['Alpha', 'Zeta']);
    });

    it('should call getTeams on ngOnInit', () => {
        vi.spyOn(component, 'getTeams').mockReturnValue(undefined);

        component.ngOnInit();

        expect(component.getTeams).toHaveBeenCalled();
    });

    it('should emit onClosed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalled();
    });

    it('should transfer team and keep lists sorted on dropTeam', () => {
        const alpha = createTeam('Alpha');
        const beta = createTeam('Beta');

        component.teamListData.teams = [beta, alpha];
        component.teamListData.filteredTeams = [beta, alpha];

        const event = {
            previousContainer: { data: [alpha] },
            container: { data: [] },
            previousIndex: 0,
            currentIndex: 0
        } as unknown as CdkDragDrop<Team[], any>;

        const dropped = component.dropTeam(event);

        expect(dropped).toEqual(alpha);
        expect(component.teamListData.teams.map(t => t.name)).toEqual(['Alpha', 'Beta']);
        expect(component.teamListData.filteredTeams.map(t => t.name)).toEqual(['Alpha', 'Beta']);
    });

    it('should allow dropped element when destination list is empty', () => {
        const item = { data: createTeam('A') } as any;
        const drop = { data: [] } as any;

        expect(component.checkDroppedElement(item, drop)).toBe(true);
    });

    it('should allow dropped element when destination has same element', () => {
        const team = createTeam('A');
        const item = { data: team } as any;
        const drop = { data: [team] } as any;

        expect(component.checkDroppedElement(item, drop)).toBe(true);
    });

    it('should not allow dropped element when destination has different element', () => {
        const item = { data: createTeam('A') } as any;
        const drop = { data: [createTeam('B')] } as any;

        expect(component.checkDroppedElement(item, drop)).toBe(false);
    });

    it('should add fight after previousFight and notify services in addFights', () => {
        const team1 = createTeam('A');
        const team2 = createTeam('B');
        const existing = createFight(20);
        const previous = createFight(30);
        const generated = createFight(40, team1, team2);
        const updatedGroup = { id: 10, fights: [existing, previous, generated] } as Group;

        component.selectedTeam1 = [team1];
        component.selectedTeam2 = [team2];
        component.group.fights = [existing, previous];
        component.previousFight = previous;

        fightServiceSpy.generateDuels.mockReturnValue(of(generated));
        groupServiceSpy.update.mockReturnValue(of(updatedGroup));
        const nextSpy = vi.spyOn(groupUpdatedServiceMock.isGroupUpdated, 'next').mockReturnValue(undefined);
        vi.spyOn(component, 'closeDialog').mockReturnValue(undefined);

        component.addFights();

        expect(fightServiceSpy.generateDuels).toHaveBeenCalled();
        expect(component.group.fights[2]).toEqual(generated);
        expect(groupServiceSpy.update).toHaveBeenCalledTimes(1);
        expect(groupServiceSpy.update).toHaveBeenCalledWith(component.group);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('addFightMessage');
        expect(nextSpy).toHaveBeenCalledTimes(1);
        expect(nextSpy).toHaveBeenCalledWith(updatedGroup);
        expect(component.closeDialog).toHaveBeenCalled();
    });

    it('should push fight when there is no previousFight', () => {
        const generated = createFight(50);

        component.selectedTeam1 = [createTeam('A')];
        component.selectedTeam2 = [createTeam('B')];
        component.previousFight = undefined;
        component.group.fights = [];

        fightServiceSpy.generateDuels.mockReturnValue(of(generated));
        groupServiceSpy.update.mockReturnValue(of(component.group));

        component.addFights();

        expect(component.group.fights).toEqual([generated]);
    });

    it('should remove the unlinked draft when group persistence replaces its identity', () => {
        const draft = createFight(40, createTeam('A'), createTeam('B'));
        component.selectedTeam1 = [draft.team1];
        component.selectedTeam2 = [draft.team2];
        fightServiceSpy.generateDuels.mockReturnValue(of(draft));
        groupServiceSpy.update.mockReturnValue(of({ id: 10, fights: [createFight(41)] } as Group));

        component.addFights();

        expect(fightServiceSpy.deleteById).toHaveBeenCalledTimes(1);

        expect(fightServiceSpy.deleteById).toHaveBeenCalledWith(40);
    });
});
