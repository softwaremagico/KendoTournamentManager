import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { Duel } from '../../models/duel';
import { Group } from '../../models/group';
import { ScoreOfTeam } from '../../models/score-of-team';
import { Team } from '../../models/team';
import { Tournament } from '../../models/tournament';
import { TournamentType } from '../../models/tournament-type';
import { RankingService } from '../../services/ranking.service';
import { MessageService } from '../../services/message.service';
import { NameUtilsService } from '../../services/name-utils.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { TournamentExtendedPropertiesService } from '../../services/tournament-extended-properties.service';
import { TeamRankingComponent } from './team-ranking.component';
import { SwissTieBreakRule } from '../../models/swiss-tie-break-rule';

describe('TeamRankingComponent', () => {
    let component: TeamRankingComponent;
    let rankingServiceSpy: MockedObject<RankingService>;
    let tournamentExtendedPropertiesServiceSpy: MockedObject<TournamentExtendedPropertiesService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let routerSpy: MockedObject<any>;
    let nameUtilsSpy: MockedObject<NameUtilsService>;

    const createTeam = (name: string): Team => ({
        name,
        members: []
    } as unknown as Team);

    beforeEach(() => {
        rankingServiceSpy = {
            getTeamsScoreRankingByGroup: vi.fn().mockName("RankingService.getTeamsScoreRankingByGroup"),
            getTeamsScoreRankingByTournament: vi.fn().mockName("RankingService.getTeamsScoreRankingByTournament"),
            getTeamsScoreRankingByGroupAsPdf: vi.fn().mockName("RankingService.getTeamsScoreRankingByGroupAsPdf"),
            getTeamsScoreRankingByTournamentAsPdf: vi.fn().mockName("RankingService.getTeamsScoreRankingByTournamentAsPdf")
        } as unknown as MockedObject<RankingService>;
        tournamentExtendedPropertiesServiceSpy = {
            getByTournamentAndKey: vi.fn().mockName("TournamentExtendedPropertiesService.getByTournamentAndKey")
        } as unknown as MockedObject<TournamentExtendedPropertiesService>;
        messageServiceSpy = {
            warningMessage: vi.fn().mockName("MessageService.warningMessage")
        } as unknown as MockedObject<MessageService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<any>;
        nameUtilsSpy = {
            getNameLastname: vi.fn().mockName("NameUtilsService.getNameLastname")
        } as unknown as MockedObject<NameUtilsService>;

        component = new TeamRankingComponent(rankingServiceSpy, {} as any, tournamentExtendedPropertiesServiceSpy, messageServiceSpy, rbacServiceSpy, routerSpy, nameUtilsSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load championship ranking by group and winners on init', () => {
        const tournament = { id: 1, type: TournamentType.CHAMPIONSHIP, name: 'T1' } as Tournament;
        const group = { id: 2, index: 0 } as Group;
        const teamA = createTeam('A');
        const teamB = createTeam('B');
        const scores = [
            { sortingIndex: 0, team: teamA },
            { sortingIndex: 0, team: teamB }
        ] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.group = group;
        component.fightsFinished = true;
        component.showDrawWarningOnInit = true;
        rankingServiceSpy.getTeamsScoreRankingByGroup.mockReturnValue(of(scores));
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: '1' } as any));

        component.ngOnInit();

        expect(rankingServiceSpy.getTeamsScoreRankingByGroup).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getTeamsScoreRankingByGroup).toHaveBeenCalledWith(2);
        expect(component.teamScores).toBe(scores);
        expect(component.numberOfWinners).toBe(1);
        expect(component.existsDraws).toBe(true);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('drawScore');
    });

    it('should not show warning when draw exists but warning on init is disabled', () => {
        const tournament = { id: 1, type: TournamentType.CHAMPIONSHIP, name: 'T1' } as Tournament;
        const group = { id: 2, index: 0 } as Group;
        const teamA = createTeam('A');
        const teamB = createTeam('B');
        const scores = [
            { sortingIndex: 0, team: teamA },
            { sortingIndex: 0, team: teamB }
        ] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.group = group;
        component.fightsFinished = true;
        component.showDrawWarningOnInit = false;
        rankingServiceSpy.getTeamsScoreRankingByGroup.mockReturnValue(of(scores));
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: '1' } as any));

        component.ngOnInit();

        expect(component.existsDraws).toBe(true);
        expect(messageServiceSpy.warningMessage).not.toHaveBeenCalled();
    });

    it('should show warning on auto-open when draw exists even if fightsFinished is false', () => {
        const tournament = { id: 1, type: TournamentType.CHAMPIONSHIP, name: 'T1' } as Tournament;
        const group = { id: 2, index: 0 } as Group;
        const teamA = createTeam('A');
        const teamB = createTeam('B');
        const scores = [
            { sortingIndex: 0, team: teamA },
            { sortingIndex: 0, team: teamB }
        ] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.group = group;
        component.fightsFinished = false;
        component.showDrawWarningOnInit = true;
        rankingServiceSpy.getTeamsScoreRankingByGroup.mockReturnValue(of(scores));
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: '1' } as any));

        component.ngOnInit();

        expect(component.existsDraws).toBe(false);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('drawScore');
    });

    it('should load non championship ranking by tournament on init', () => {
        const tournament = { id: 5, type: TournamentType.LEAGUE, name: 'L1' } as Tournament;
        const scores = [{ sortingIndex: 0, team: createTeam('A') }] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        rankingServiceSpy.getTeamsScoreRankingByTournament.mockReturnValue(of(scores));

        component.ngOnInit();

        expect(rankingServiceSpy.getTeamsScoreRankingByTournament).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getTeamsScoreRankingByTournament).toHaveBeenCalledWith(5);
        expect(component.teamScores).toBe(scores);
        expect(component.numberOfWinners).toBe(1);
    });

    it('should show warning for non championship tournaments when winner is tied and auto-open warning is enabled', () => {
        const tournament = { id: 5, type: TournamentType.LEAGUE, name: 'L1' } as Tournament;
        const scores = [
            { sortingIndex: 0, team: createTeam('A') },
            { sortingIndex: 0, team: createTeam('B') }
        ] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.fightsFinished = true;
        component.showDrawWarningOnInit = true;
        rankingServiceSpy.getTeamsScoreRankingByTournament.mockReturnValue(of(scores));

        component.ngOnInit();

        expect(component.existsDraws).toBe(true);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledTimes(1);
        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('drawTopPositionsScore');
    });

    it('should show top positions warning key for non championship tournament types like loop', () => {
        const tournament = { id: 6, type: TournamentType.LOOP, name: 'L2' } as Tournament;
        const scores = [
            { sortingIndex: 0, team: createTeam('A') },
            { sortingIndex: 0, team: createTeam('B') }
        ] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.fightsFinished = true;
        component.showDrawWarningOnInit = true;
        rankingServiceSpy.getTeamsScoreRankingByTournament.mockReturnValue(of(scores));

        component.ngOnInit();

        expect(messageServiceSpy.warningMessage).toHaveBeenCalledTimes(1);

        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('drawTopPositionsScore');
    });

    it('should show top positions warning key for swiss tournaments with champion draw', () => {
        const tournament = {
            id: 9,
            type: TournamentType.SWISS,
            name: 'S1',
            tournamentScore: { pointsByVictory: 3, pointsByDraw: 1 }
        } as unknown as Tournament;
        const scores = [
            { sortingIndex: 0, team: createTeam('A'), wonFights: 2, drawFights: 0 },
            { sortingIndex: 1, team: createTeam('B'), wonFights: 2, drawFights: 0 }
        ] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.fightsFinished = true;
        component.showDrawWarningOnInit = true;
        rankingServiceSpy.getTeamsScoreRankingByTournament.mockReturnValue(of(scores));
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: SwissTieBreakRule.BUCHHOLZ } as any));

        component.ngOnInit();

        expect(messageServiceSpy.warningMessage).toHaveBeenCalledTimes(1);

        expect(messageServiceSpy.warningMessage).toHaveBeenCalledWith('drawTopPositionsScore');
    });

    it('should load swiss tournament ranking and selected tie-break rule on init', () => {
        const tournament = { id: 9, type: TournamentType.SWISS, name: 'S1' } as Tournament;
        const group = { id: 11, index: 0 } as Group;
        const scores = [{ sortingIndex: 0, team: createTeam('A') }] as unknown as ScoreOfTeam[];

        component.tournament = tournament;
        component.group = group;
        rankingServiceSpy.getTeamsScoreRankingByTournament.mockReturnValue(of(scores));
        tournamentExtendedPropertiesServiceSpy.getByTournamentAndKey.mockReturnValue(of({ propertyValue: SwissTieBreakRule.BUCHHOLZ } as any));

        component.ngOnInit();

        expect(rankingServiceSpy.getTeamsScoreRankingByTournament).toHaveBeenCalledTimes(1);

        expect(rankingServiceSpy.getTeamsScoreRankingByTournament).toHaveBeenCalledWith(9);
        expect(component.teamScores).toBe(scores);
        expect((component as any).swissTieBreakRule).toBe(SwissTieBreakRule.BUCHHOLZ);
        expect((component as any).showSwissTieBreakScore()).toBe(true);
    });

    it('should format swiss tie-break value based on selected rule', () => {
        component.tournament = { type: TournamentType.SWISS } as Tournament;
        (component as any).swissTieBreakRule = SwissTieBreakRule.BUCHHOLZ;
        expect((component as any).getSwissTieBreakValue({ swissTieBreakValue: 12.6 } as ScoreOfTeam)).toBe('13');

        (component as any).swissTieBreakRule = SwissTieBreakRule.SONNEBORN_BERGER;
        expect((component as any).getSwissTieBreakValue({ swissTieBreakValue: 12.64 } as ScoreOfTeam)).toBe('12.6');
    });

    it('should detect draw winner based on sortingIndex and fightsFinished', () => {
        component.tournament = { type: TournamentType.LEAGUE } as Tournament;
        component.fightsFinished = true;
        component.teamScores = [
            { sortingIndex: 0, team: createTeam('A') },
            { sortingIndex: 0, team: createTeam('B') }
        ] as unknown as ScoreOfTeam[];

        expect(component.isDrawWinner(0)).toBe(true);
        expect(component.isDrawWinner(1)).toBe(false);
    });

    it('should detect swiss final winner draw using match points', () => {
        component.tournament = {
            type: TournamentType.SWISS,
            tournamentScore: { pointsByVictory: 3, pointsByDraw: 1 } as any
        } as Tournament;
        component.fightsFinished = true;

        const teamA = createTeam('A');
        const teamB = createTeam('B');
        component.teamScores = [
            { sortingIndex: 0, team: teamA, wonFights: 2, drawFights: 0 } as ScoreOfTeam,
            { sortingIndex: 1, team: teamB, wonFights: 2, drawFights: 0 } as ScoreOfTeam,
            { sortingIndex: 2, team: createTeam('C'), wonFights: 1, drawFights: 0 } as ScoreOfTeam
        ];

        expect(component.isDrawWinner(0)).toBe(true);
        expect(component.isDrawWinner(1)).toBe(false);
        expect(component.importantDrawWinner()).toBe(true);
        expect(component.getDrawWinners(0)).toEqual([teamA, teamB]);
    });

    it('should return draw winners for an index', () => {
        const teamA = createTeam('A');
        const teamB = createTeam('B');
        component.fightsFinished = true;
        component.teamScores = [
            { sortingIndex: 0, team: teamA },
            { sortingIndex: 0, team: teamB },
            { sortingIndex: 1, team: createTeam('C') }
        ] as unknown as ScoreOfTeam[];

        const winners = component.getDrawWinners(0);

        expect(winners).toEqual([teamA, teamB]);
    });

    it('should emit onClosed when closeDialog is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closeDialog();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });

    it('should set untie teams popup and draw teams when untieTeams is called', () => {
        const teamA = createTeam('A');
        component.fightsFinished = true;
        component.teamScores = [{ sortingIndex: 0, team: teamA }] as unknown as ScoreOfTeam[];

        component.untieTeams(0);

        expect((component as any).untieTeamsPopup).toBe(true);
        expect((component as any).drawTeams).toEqual([teamA]);
    });

    it('should close untie popup and emit duels on untieFights when duels exist', () => {
        const duels = [new Duel()];
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);
        (component as any).untieTeamsPopup = true;

        component.untieFights(duels);

        expect((component as any).untieTeamsPopup).toBe(false);
        expect(component.closed.emit).toHaveBeenCalledTimes(1);
        expect(component.closed.emit).toHaveBeenCalledWith(duels);
    });

    it('should close untie popup and not emit when untieFights receives empty duels', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);
        (component as any).untieTeamsPopup = true;

        component.untieFights([]);

        expect((component as any).untieTeamsPopup).toBe(false);
        expect(component.closed.emit).not.toHaveBeenCalled();
    });

    it('should navigate to statistics and close dialog when openStatistics is called', () => {
        component.tournament = { id: 12, name: 'T Stats' } as Tournament;
        vi.spyOn(component, 'closeDialog').mockReturnValue(undefined);

        component.openStatistics();

        expect(component.closeDialog).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledTimes(1);
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/tournaments/statistics'], { state: { tournamentId: 12 } });
    });

    it('should build team members tooltip text with line breaks', () => {
        const team = {
            members: [{ id: 1 } as any, { id: 2 } as any]
        } as Team;
        nameUtilsSpy.getNameLastname.mockReturnValueOnce('John Doe').mockReturnValueOnce('Jane Roe');

        const result = component.getTeamMembers(team);

        expect(result).toBe('John Doe\nJane Roe\n');
    });
});
