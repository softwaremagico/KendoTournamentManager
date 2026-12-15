import type { MockedObject } from "vitest";
import { BehaviorSubject, of, Subject } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { FightListComponent } from './fight-list.component';
import { MessageService } from '../../services/message.service';
import { FightService } from '../../services/fight.service';
import { TournamentService } from '../../services/tournament.service';
import { GroupService } from '../../services/group.service';
import { DuelService } from '../../services/duel.service';
import { TimeChangedService } from '../../services/notifications/time-changed.service';
import { DuelChangedService } from '../../services/notifications/duel-changed.service';
import { UntieAddedService } from '../../services/notifications/untie-added.service';
import { UserSessionService } from '../../services/user-session.service';
import { MembersOrderChangedService } from '../../services/notifications/members-order-changed.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { GroupUpdatedService } from '../../services/notifications/group-updated.service';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { EnvironmentService } from '../../environment.service';
import { LoginService } from '../../services/login.service';
import { AudioService } from '../../services/audio.service';
import { ProjectModeChangedService } from '../../services/notifications/project-mode-changed.service';
import { FileService } from '../../services/file.service';
import { RxStompService } from '../../websockets/rx-stomp.service';
import { Tournament } from '../../models/tournament';
import { TournamentScore } from '../../models/tournament-score.model';
import { TournamentType } from '../../models/tournament-type';
import { Fight } from '../../models/fight';
import { Duel } from '../../models/duel';
import { Group } from '../../models/group';
import { Team } from '../../models/team';
import { Participant } from '../../models/participant';
import { Score } from '../../models/score';
import { DuelType } from '../../models/duel-type';
import { Message } from '@stomp/stompjs';

describe('FightListComponent', () => {
    let component: FightListComponent;
    let routerSpy: MockedObject<Router>;
    let activatedRouteStub: ActivatedRoute;
    let tournamentServiceSpy: MockedObject<TournamentService>;
    let fightServiceSpy: MockedObject<FightService>;
    let environmentServiceSpy: MockedObject<EnvironmentService>;
    let groupServiceSpy: MockedObject<GroupService>;
    let duelServiceSpy: MockedObject<DuelService>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let messageServiceSpy: MockedObject<MessageService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let fileServiceSpy: MockedObject<FileService>;
    let loginServiceSpy: MockedObject<LoginService>;
    let audioServiceSpy: MockedObject<AudioService>;

    let timeChangedServiceMock: TimeChangedService;
    let duelChangedServiceMock: DuelChangedService;
    let untieAddedServiceMock: UntieAddedService;
    let membersOrderChangedServiceMock: MembersOrderChangedService;
    let groupUpdatedServiceMock: GroupUpdatedService;
    let systemOverloadServiceMock: SystemOverloadService;
    let rxStompServiceMock: RxStompService;
    let reconnectedSubject: Subject<void>;
    let projectModeChangedServiceMock: ProjectModeChangedService;

    const buildTournament = (): Tournament => {
        const tournament = new Tournament();
        tournament.id = 9;
        tournament.name = 'Winter Cup';
        tournament.type = TournamentType.LEAGUE;
        tournament.teamSize = 3;
        tournament.shiaijos = 2;
        tournament.duelsDuration = 180;
        tournament.tournamentScore = new TournamentScore();
        return tournament;
    };

    const buildParticipant = (id: number, name: string, lastname: string, clubName = 'Club'): Participant => ({
        id,
        name,
        lastname,
        idCard: `ID-${id}`,
        club: { name: clubName } as any,
        hasAvatar: false
    } as Participant);

    const buildTeam = (id: number, name: string, members: (Participant | undefined)[]): Team => ({
        id,
        name,
        members
    } as Team);

    const buildDuel = (id: number, finished = false, substitute = false): Duel => ({
        id,
        finished,
        substitute,
        competitor1: buildParticipant(id * 10 + 1, 'Alice', 'Álvarez', 'Dojo Norte'),
        competitor2: buildParticipant(id * 10 + 2, 'Bob', 'Muñoz', 'Dojo Sur'),
        competitor1Score: [],
        competitor2Score: [],
        duration: 0,
        totalDuration: 180,
        type: DuelType.STANDARD
    } as any);

    const buildFight = (id: number, duels: Duel[], shiaijo = 0, level = 0, finishedNames = false): Fight => ({
        id,
        duels,
        shiaijo,
        level,
        team1: buildTeam(id * 10 + 1, finishedNames ? 'Equipo Finalizado' : 'Equipo Águila', [buildParticipant(1, 'Álvaro', 'Pérez', 'Kendo Club')]),
        team2: buildTeam(id * 10 + 2, 'Equipo León', [buildParticipant(2, 'Lucía', 'Gómez', 'Bushido Club')])
    } as Fight);

    const buildGroup = (id: number, level: number, fights: Fight[], unties: Duel[] = [], shiaijo = 0): Group => ({
        id,
        level,
        index: id,
        fights,
        unties,
        shiaijo,
        teams: []
    } as any);

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate"),
            getCurrentNavigation: vi.fn().mockName("Router.getCurrentNavigation")
        } as unknown as MockedObject<Router>;
        activatedRouteStub = {
            snapshot: {
                queryParamMap: {
                    get: vi.fn().mockName('get').mockReturnValue(null)
                }
            }
        } as any;
        tournamentServiceSpy = {
            get: vi.fn().mockName("TournamentService.get"),
            update: vi.fn().mockName("TournamentService.update")
        } as unknown as MockedObject<TournamentService>;
        fightServiceSpy = {
            create: vi.fn().mockName("FightService.create"),
            createNext: vi.fn().mockName("FightService.createNext"),
            update: vi.fn().mockName("FightService.update"),
            delete: vi.fn().mockName("FightService.delete"),
            getFightSummaryPDf: vi.fn().mockName("FightService.getFightSummaryPDf")
        } as unknown as MockedObject<FightService>;
        environmentServiceSpy = {
            getWebsocketPrefix: vi.fn().mockName("EnvironmentService.getWebsocketPrefix")
        } as unknown as MockedObject<EnvironmentService>;
        groupServiceSpy = {
            getFromTournament: vi.fn().mockName("GroupService.getFromTournament"),
            setTeams: vi.fn().mockName("GroupService.setTeams"),
            update: vi.fn().mockName("GroupService.update")
        } as unknown as MockedObject<GroupService>;
        duelServiceSpy = {
            update: vi.fn().mockName("DuelService.update")
        } as unknown as MockedObject<DuelService>;
        userSessionServiceSpy = {
            getSwappedColors: vi.fn().mockName("UserSessionService.getSwappedColors"),
            getSwappedTeams: vi.fn().mockName("UserSessionService.getSwappedTeams"),
            enableSwappedColors: vi.fn().mockName("UserSessionService.enableSwappedColors"),
            disableSwappedColors: vi.fn().mockName("UserSessionService.disableSwappedColors"),
            enableSwappedTeams: vi.fn().mockName("UserSessionService.enableSwappedTeams"),
            disableSwappedTeams: vi.fn().mockName("UserSessionService.disableSwappedTeams")
        } as unknown as MockedObject<UserSessionService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            errorMessage: vi.fn().mockName("MessageService.errorMessage")
        } as unknown as MockedObject<MessageService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        fileServiceSpy = {
            getTournamentPicture: vi.fn().mockName("FileService.getTournamentPicture")
        } as unknown as MockedObject<FileService>;
        loginServiceSpy = {
            isLoggedIn: vi.fn().mockName("LoginService.isLoggedIn"),
            getTenantId: vi.fn().mockName("LoginService.getTenantId"),
            setGuestUserSession: vi.fn().mockName("LoginService.setGuestUserSession")
        } as unknown as MockedObject<LoginService>;
        audioServiceSpy = {
            playWhistle: vi.fn().mockName("AudioService.playWhistle"),
            stopWhistle: vi.fn().mockName("AudioService.stopWhistle")
        } as unknown as MockedObject<AudioService>;

        timeChangedServiceMock = {
            isElapsedTimeChanged: new BehaviorSubject<number>(0),
            isTotalTimeChanged: new BehaviorSubject<number>(0)
        } as TimeChangedService;
        duelChangedServiceMock = {
            isDuelUpdated: new BehaviorSubject<Duel>(new Duel())
        } as DuelChangedService;
        untieAddedServiceMock = {
            isDuelsAdded: new BehaviorSubject<Duel[]>([])
        } as UntieAddedService;
        membersOrderChangedServiceMock = {
            membersOrderChanged: new BehaviorSubject<Fight>(new Fight()),
            membersOrderAllowed: new BehaviorSubject<boolean>(false)
        } as MembersOrderChangedService;
        groupUpdatedServiceMock = {
            isGroupUpdated: new BehaviorSubject<Group>(new Group())
        } as GroupUpdatedService;
        systemOverloadServiceMock = {
            isTransactionalBusy: { next: vi.fn().mockName('next') }
        } as any;
        reconnectedSubject = new Subject<void>();
        rxStompServiceMock = { reconnected$: reconnectedSubject.asObservable() } as RxStompService;
        projectModeChangedServiceMock = {
            isProjectMode: new BehaviorSubject<boolean>(false)
        } as ProjectModeChangedService;

        (routerSpy as any).lastSuccessfulNavigation = () => ({ extras: { state: { tournamentId: 9 } } } as any);
        environmentServiceSpy.getWebsocketPrefix.mockReturnValue('/ws');
        userSessionServiceSpy.getSwappedColors.mockReturnValue(false);
        userSessionServiceSpy.getSwappedTeams.mockReturnValue(false);
        loginServiceSpy.isLoggedIn.mockReturnValue(true);
        loginServiceSpy.getTenantId.mockReturnValue(1);
        tournamentServiceSpy.update.mockReturnValue(of({}) as any);
        duelServiceSpy.update.mockReturnValue(of({}) as any);
        fightServiceSpy.create.mockReturnValue(of([] as any));
        fightServiceSpy.update.mockReturnValue(of({}) as any);
        fightServiceSpy.delete.mockReturnValue(of({}) as any);
        fightServiceSpy.getFightSummaryPDf.mockReturnValue(of(new Blob(['pdf'])) as any);
        fileServiceSpy.getTournamentPicture.mockReturnValue(of(null) as any);

        component = new FightListComponent(routerSpy, activatedRouteStub, tournamentServiceSpy, fightServiceSpy, environmentServiceSpy, groupServiceSpy, duelServiceSpy, timeChangedServiceMock, duelChangedServiceMock, untieAddedServiceMock, groupUpdatedServiceMock, userSessionServiceSpy, membersOrderChangedServiceMock, messageServiceSpy, rbacServiceSpy, fileServiceSpy, systemOverloadServiceMock, rxStompServiceMock, loginServiceSpy, audioServiceSpy, projectModeChangedServiceMock);

        component.tournament = buildTournament();
        component.groups = [];
        component.filteredFights = new Map<number, Fight[]>();
        component.filteredUnties = new Map<number, Duel[]>();
        component.filteredLevels = [];
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize data on ngOnInit when a session is already active', () => {
        (component as any).tournamentId = 9;
        const initializeData = vi.spyOn(component, 'initializeData').mockReturnValue(undefined);

        component.ngOnInit();

        expect(initializeData).toHaveBeenCalled();
        expect(loginServiceSpy.setGuestUserSession).not.toHaveBeenCalled();
    });

    it('should initialize Senbatsu groups without requesting automatic fights', () => {
        component.tournament = { id: 9, type: TournamentType.SENBATSU } as Tournament;
        (component as any).tournamentId = 9;
        const group = { id: 1, teams: [], fights: [] } as unknown as Group;
        groupServiceSpy.setTeams.mockReturnValue(of(group));
        const refresh = vi.spyOn(component as any, 'refreshFights').mockReturnValue(undefined);

        component.createGroupFight([{} as Team]);

        expect(fightServiceSpy.create).not.toHaveBeenCalled();
        expect(refresh).toHaveBeenCalled();
    });

    it('should not request a protected banner without picture permission', () => {
        component.tournament = { id: 9 } as Tournament;
        rbacServiceSpy.isAllowed.mockReturnValue(false);

        component.loadTournamentBanner();

        expect(fileServiceSpy.getTournamentPicture).not.toHaveBeenCalled();
    });

    it('should select fight and infer selected group', () => {
        const fight = buildFight(1, [buildDuel(1)]);
        const group = buildGroup(1, 0, [fight]);
        component.groups = [group];

        component.selectFight(fight);

        expect(component.selectedFight).toBe(fight);
        expect(component.selectedGroup).toBe(group);
    });

    it('should clear selectedGroup when selectFight receives undefined', () => {
        component.selectedGroup = buildGroup(1, 0, []);

        component.selectFight(undefined);

        expect(component.selectedFight).toBeUndefined();
        expect(component.selectedGroup).toBeUndefined();
    });

    it('should detect when a fight is over only if all duels are finished', () => {
        expect(component.isFightOver(buildFight(1, [buildDuel(1, true), buildDuel(2, true)]))).toBe(true);
        expect(component.isFightOver(buildFight(2, [buildDuel(3, true), buildDuel(4, false)]))).toBe(false);
    });

    it('should allow timer only when selected duel can start', () => {
        vi.spyOn(component.resetTimerPosition, 'next').mockReturnValue(undefined);
        component.selectedDuel = buildDuel(1);

        component.showTimer(true);

        expect(component.timer).toBe(true);
        expect(component.resetTimerPosition.next).toHaveBeenCalledWith(true);
    });

    it('should not show timer when duel cannot start', () => {
        vi.spyOn(component.resetTimerPosition, 'next').mockReturnValue(undefined);
        component.selectedDuel = { competitor1: null, competitor2: null } as any;

        component.showTimer(true);

        expect(component.timer).toBe(false);
        expect(component.resetTimerPosition.next).not.toHaveBeenCalled();
    });

    it('should set and remove ippon scores for absent competitor', () => {
        const duel = {
            competitor1: buildParticipant(1, 'Ana', 'Lopez'),
            competitor2: null,
            competitor1Score: [],
            competitor2Score: []
        } as any;

        component.setIpponScores(duel);
        expect(duel.competitor1Score).toEqual([Score.FUSEN_GACHI, Score.FUSEN_GACHI]);

        component.removeIpponScores(duel);
        expect(duel.competitor1Score).toEqual([]);
    });

    it('should compute group ranking to show preferring finishedGroup', () => {
        const selected = buildGroup(1, 0, []);
        const finished = buildGroup(2, 0, []);
        component.selectedGroup = selected;
        component.finishedGroup = finished;

        expect(component.groupRankingToShow()).toBe(finished);

        component.finishedGroup = null;
        expect(component.groupRankingToShow()).toBe(selected);
    });

    it('should find group for selected duel in fights and unties', () => {
        const duelInFight = buildDuel(10);
        const untie = buildDuel(20);
        const group = buildGroup(1, 0, [buildFight(1, [duelInFight])], [untie]);
        component.groups = [group];

        expect(component.getGroup(duelInFight)).toBe(group);
        expect(component.getGroup(untie)).toBe(group);
        expect(component.getGroup(undefined)).toBeNull();
    });

    it('should return group-pending when group has unfinished duels and is not selected', () => {
        const pendingGroup = buildGroup(1, 0, [buildFight(1, [buildDuel(1, false)])]);

        expect(component.getGroupCardClass(pendingGroup)).toBe('group-pending');
    });

    it('should return group-finished when group has all duels finished and is not selected', () => {
        const finishedGroup = buildGroup(1, 0, [buildFight(1, [buildDuel(1, true)])]);

        expect(component.getGroupCardClass(finishedGroup)).toBe('group-finished');
    });

    it('should return group-selected with priority over finished state', () => {
        const finishedSelectedGroup = buildGroup(1, 0, [buildFight(1, [buildDuel(1, true)])]);
        component.selectedGroup = finishedSelectedGroup;

        expect(component.getGroupCardClass(finishedSelectedGroup)).toBe('group-selected');
    });

    it('should report all duels over only when all fights and unties are finished', () => {
        component.groups = [
            buildGroup(1, 0, [buildFight(1, [buildDuel(1, true)])], [buildDuel(2, true)])
        ];
        expect(component.areAllDuelsOver()).toBe(true);

        component.groups = [
            buildGroup(1, 0, [buildFight(1, [buildDuel(1, false)])], [])
        ];
        expect(component.areAllDuelsOver()).toBe(false);
    });

    it('should select first unfinished untie before fight duels', () => {
        const untie = buildDuel(5, false, false);
        const fight = buildFight(1, [buildDuel(6, false, false)]);
        component.groups = [buildGroup(1, 0, [fight], [untie])];
        vi.spyOn(component, 'resetFilter').mockReturnValue(undefined);
        vi.spyOn(component, 'selectDuel');
        vi.spyOn(component, 'selectFight');

        const found = component.selectFirstUnfinishedDuel();

        expect(found).toBe(true);
        expect(component.selectDuel).toHaveBeenCalledWith(untie);
        expect(component.selectFight).not.toHaveBeenCalledWith(fight);
    });

    it('should select first unfinished fight duel when there are no valid unties', () => {
        const fightDuel = buildDuel(7, false, false);
        const fight = buildFight(2, [fightDuel]);
        component.groups = [buildGroup(1, 0, [fight], [buildDuel(8, true, false)])];
        vi.spyOn(component, 'resetFilter').mockReturnValue(undefined);

        const found = component.selectFirstUnfinishedDuel();

        expect(found).toBe(true);
        expect(component.selectedFight).toBe(fight);
        expect(component.selectedDuel).toBe(fightDuel);
    });

    it('should update selected duel and time notifications when selecting duel', () => {
        const duel = buildDuel(1);
        duel.duration = 12;
        duel.totalDuration = 90;

        component.selectDuel(duel);

        expect(component.selectedDuel).toBe(duel);
        expect(duelChangedServiceMock.isDuelUpdated.value).toBe(duel);
        expect(timeChangedServiceMock.isElapsedTimeChanged.value).toBe(12);
        expect(timeChangedServiceMock.isTotalTimeChanged.value).toBe(90);
    });

    it('should ignore substitute duels on selectDuel', () => {
        const duel = buildDuel(1, false, true);

        component.selectDuel(duel);

        expect(component.selectedDuel).toBeUndefined();
    });

    it('should toggle swapped colors and persist them', () => {
        component.swapColors();
        expect(component.swappedColors).toBe(true);
        expect(userSessionServiceSpy.enableSwappedColors).toHaveBeenCalled();
    });

    it('should toggle swapped teams and persist them', () => {
        component.swapTeams();
        expect(component.swappedTeams).toBe(true);
        expect(userSessionServiceSpy.enableSwappedTeams).toHaveBeenCalled();
    });

    it('should persist disabled colors and teams when toggled back', () => {
        component.swapColors();
        component.swapColors();
        expect(component.swappedColors).toBe(false);
        expect(userSessionServiceSpy.disableSwappedColors).toHaveBeenCalled();

        component.swapTeams();
        component.swapTeams();
        expect(component.swappedTeams).toBe(false);
        expect(userSessionServiceSpy.disableSwappedTeams).toHaveBeenCalled();
    });

    it('should enable member order and notify service', () => {
        component.enableMemberOrder(true);

        expect(component.membersOrder).toBe(true);
        expect(membersOrderChangedServiceMock.membersOrderAllowed.value).toBe(true);
    });

    it('should filter fights by normalized member and team names', () => {
        const matchingFight = buildFight(1, [buildDuel(1)], 0, 2);
        const nonMatchingFight = {
            ...buildFight(2, [buildDuel(2)], 1, 1),
            team1: buildTeam(1, 'Tigres', [buildParticipant(3, 'Mario', 'Rossi', 'Roma Club')]),
            team2: buildTeam(2, 'Lobos', [buildParticipant(4, 'Paolo', 'Verdi', 'Milano Club')])
        } as Fight;
        const matchingUntie = {
            ...buildDuel(3),
            competitor1: buildParticipant(5, 'Ángel', 'Núñez', 'Kyoto Club'),
            competitor2: buildParticipant(6, 'Sora', 'Tanaka', 'Osaka Club')
        } as Duel;

        component.groups = [
            buildGroup(1, 0, [matchingFight, nonMatchingFight], [matchingUntie], 0)
        ];

        component.filter('angel');

        expect(component.filteredFights.get(1)).toHaveLength(0);
        expect(component.filteredUnties.get(1)).toHaveLength(1);

        component.filter('aguila');
        expect(component.filteredFights.get(1)).toHaveLength(1);
        expect(component.filteredLevels).toContain(2);
    });

    it('should respect selected shiaijo and hideFinishedFights during filtering', () => {
        const finishedFight = buildFight(1, [buildDuel(1, true)], 0, 0, true);
        const openFight = buildFight(2, [buildDuel(2, false)], 1, 1);
        component.groups = [
            buildGroup(1, 0, [finishedFight], [], 0),
            buildGroup(2, 1, [openFight], [], 1)
        ];
        component.selectedShiaijo = 1;
        component.hideFinishedFights = true;

        component.filter('equipo');

        expect(component.filteredFights.get(1)).toHaveLength(0);
        expect(component.filteredFights.get(2)).toHaveLength(1);
    });

    it('should reset filter and emit reset signal', () => {
        vi.spyOn(component, 'filter').mockReturnValue(undefined);
        vi.spyOn(component.resetFilterValue, 'next').mockReturnValue(undefined);

        component.resetFilter();

        expect(component.filter).toHaveBeenCalledWith('');
        expect(component.resetFilterValue.next).toHaveBeenCalledWith(true);
    });

    it('should provide shiaijo tag based on selected index', () => {
        component.selectedShiaijo = -1;
        expect(component.getShiaijoTag()).toBe('-');

        component.selectedShiaijo = 1;
        expect(component.getShiaijoTag()).toBe(Tournament.SHIAIJO_NAMES[1]);
    });

    it('should change project mode, hide finished fights and emit update', () => {
        vi.spyOn(component, 'resetFilter').mockReturnValue(undefined);

        component.changeProjectMode(true);

        expect(component.projectorMode).toBe(true);
        expect(component.hideFinishedFights).toBe(true);
        expect(component.resetFilter).toHaveBeenCalled();
        expect(projectModeChangedServiceMock.isProjectMode.value).toBe(true);
    });

    it('should finish tournament when date is provided and reopen when date is undefined', () => {
        component.tournament = buildTournament();
        const finishDate = new Date('2024-06-01');

        component.finishTournament(finishDate);
        expect(component.tournament.finishedAt).toEqual(finishDate);
        expect(tournamentServiceSpy.update).toHaveBeenCalledTimes(1);

        component.finishTournament(undefined);
        expect(component.tournament.finishedAt).toBeUndefined();
        expect(tournamentServiceSpy.update).toHaveBeenCalledTimes(2);
    });

    it('should open league generator popup for SWISS tournaments', () => {
        component.tournament.type = TournamentType.SWISS;
        (component as any).openLeagueGeneratorPopup = false;

        component.generateElements();

        expect((component as any).openLeagueGeneratorPopup).toBe(true);
    });

    it('should set openLeagueGeneratorPopup for all league-like tournament types', () => {
        const leagueLikeTypes: TournamentType[] = [
            TournamentType.LEAGUE,
            TournamentType.LOOP,
            TournamentType.KING_OF_THE_MOUNTAIN,
            TournamentType.BUBBLE_SORT,
            TournamentType.SENBATSU,
            TournamentType.SWISS
        ];

        for (const tournamentType of leagueLikeTypes) {
            component.tournament.type = tournamentType;
            (component as any).openLeagueGeneratorPopup = false;

            component.generateElements();

            expect((component as any).openLeagueGeneratorPopup, `${tournamentType} should enable openLeagueGeneratorPopup`).toBe(true);
        }
    });

    it('should use the same generator flow for SWISS and LEAGUE tournaments', () => {
        const tournamentTypes = [TournamentType.SWISS, TournamentType.LEAGUE];
        const openBracketsManagerSpy = vi.spyOn(component, 'openBracketsManager').mockReturnValue(undefined);

        for (const tournamentType of tournamentTypes) {
            component.tournament.type = tournamentType;
            (component as any).openLeagueGeneratorPopup = false;

            component.generateElements();

            expect((component as any).openLeagueGeneratorPopup, `${tournamentType} should open the league generator popup`).toBe(true);
            expect(openBracketsManagerSpy, `${tournamentType} should not open the brackets manager`).not.toHaveBeenCalled();

            openBracketsManagerSpy.mockClear();
        }
    });

    it('should open brackets manager for CHAMPIONSHIP tournaments', () => {
        component.tournament.type = TournamentType.CHAMPIONSHIP;
        vi.spyOn(component, 'openBracketsManager').mockReturnValue(undefined);

        component.generateElements();

        expect(component.openBracketsManager).toHaveBeenCalled();
    });

    it('should open league generator popup for LEAGUE tournaments', () => {
        component.tournament.type = TournamentType.LEAGUE;
        (component as any).openLeagueGeneratorPopup = false;

        component.generateElements();

        expect((component as any).openLeagueGeneratorPopup).toBe(true);
    });

    it('should choose teams or competitors classification according to tournament setup', () => {
        vi.spyOn(component, 'showTeamsClassification').mockReturnValue(undefined);
        vi.spyOn(component, 'showCompetitorsClassification').mockReturnValue(undefined);

        component.tournament = buildTournament();
        component.showClassification();
        expect(component.showTeamsClassification).toHaveBeenCalledWith(true, true);

        component.tournament.teamSize = 1;
        component.tournament.type = TournamentType.CUSTOMIZED;
        component.showClassification();
        expect(component.showCompetitorsClassification).toHaveBeenCalled();

        component.tournament.type = TournamentType.SWISS;
        component.showClassification();
        expect(component.showTeamsClassification).toHaveBeenCalledWith(true, true);
    });

    it('should refresh fights when an untie websocket event arrives from another session', () => {
        const untiesTopic$ = new Subject<Message>();
        const fightsTopic$ = new Subject<Message>();
        (rxStompServiceMock as any).watch = vi.fn().mockName('watch').mockImplementation((topic: string) => {
            if (topic.endsWith('/unties')) {
                return untiesTopic$.asObservable();
            }
            return fightsTopic$.asObservable();
        });

        localStorage.setItem('session', 'current-session');
        tournamentServiceSpy.get.mockReturnValue(of(buildTournament()));
        groupServiceSpy.getFromTournament.mockReturnValue(of([]));
        const refreshSpy = vi.spyOn(component as any, 'refreshFights').mockReturnValue(undefined);

        component.initializeData();
        refreshSpy.mockClear();

        untiesTopic$.next({
            body: JSON.stringify({ topic: 'Duel', session: 'other-session' })
        } as Message);

        expect(refreshSpy).toHaveBeenCalledTimes(1);
    });

    it('should resynchronise fights after a websocket reconnection', () => {
        Object.defineProperty(component, 'tournamentId', { value: 9, configurable: true });
        (rxStompServiceMock as any).watch = vi.fn().mockName('watch').mockReturnValue(new Subject<Message>().asObservable());
        tournamentServiceSpy.get.mockReturnValue(of(buildTournament()));
        groupServiceSpy.getFromTournament.mockReturnValue(of([]));
        const refreshSpy = vi.spyOn(component as any, 'refreshFights').mockReturnValue(undefined);

        component.initializeData();
        refreshSpy.mockClear();

        reconnectedSubject.next();

        expect(refreshSpy).toHaveBeenCalledTimes(1);
    });

    it('should ignore untie websocket events from the same session', () => {
        const untiesTopic$ = new Subject<Message>();
        const fightsTopic$ = new Subject<Message>();
        (rxStompServiceMock as any).watch = vi.fn().mockName('watch').mockImplementation((topic: string) => {
            if (topic.endsWith('/unties')) {
                return untiesTopic$.asObservable();
            }
            return fightsTopic$.asObservable();
        });

        localStorage.setItem('session', 'current-session');
        tournamentServiceSpy.get.mockReturnValue(of(buildTournament()));
        groupServiceSpy.getFromTournament.mockReturnValue(of([]));
        const refreshSpy = vi.spyOn(component as any, 'refreshFights').mockReturnValue(undefined);

        component.initializeData();
        refreshSpy.mockClear();

        untiesTopic$.next({
            body: JSON.stringify({ topic: 'Duel', session: 'current-session' })
        } as Message);

        expect(refreshSpy).not.toHaveBeenCalled();
    });

    it('replaces fights and groups received through websocket topics', () => {
        const group = buildGroup(1, 0, [buildFight(1, [buildDuel(1)])]);
        component.groups = [group];
        component.filteredFights.set(1, [...group.fights]);
        component.selectedFight = group.fights[0];
        component.selectedDuel = group.fights[0].duels[0];
        groupServiceSpy.getFromTournament.mockReturnValue(of([buildGroup(1, 0, [buildFight(1, [buildDuel(1)])])]));

        const replacement = buildFight(1, [buildDuel(1, true)]);
        (component as any).replaceFight(replacement);
        expect(component.selectedFight).toBe(replacement);
        expect(component.filteredFights.get(1)![0]).toBe(replacement);

        (component as any).replaceGroup(buildGroup(1, 0, [replacement]));
        expect(component.selectedGroup!.fights[0]).toBe(replacement);
        expect(component.selectedFight).toBe(replacement);
    });

    it('adds, deletes and navigates between fight elements', () => {
        const duel = buildDuel(1);
        const fight = buildFight(2, [duel]);
        const untie = buildDuel(3, false, false);
        untie.type = DuelType.UNDRAW;
        const group = buildGroup(1, 0, [fight], [untie]);
        component.groups = [group];
        component.selectFight(fight);
        groupServiceSpy.update.mockReturnValue(of(group));
        groupServiceSpy.getFromTournament.mockReturnValue(of([group]));
        tournamentServiceSpy.get.mockReturnValue(of(component.tournament));

        component.addElement();
        expect((component as any).openNewFightPopup).toBe(true);
        expect((component as any).newFight.shiaijo).toBe(0);

        expect(component.getDeleteTeamParams().team1).toBe(fight.team1.name);
        component.swapTeams();
        expect(component.getDeleteTeamParams().team1).toBe(fight.team2.name);

        component.selectDuel(group.unties[0]);
        component.deleteElement();
        expect(group.unties).toHaveLength(0);
        expect(groupServiceSpy.update).toHaveBeenCalled();
    });

    it('creates a group fight for league tournaments', () => {
        Object.defineProperty(component, 'tournamentId', { value: 9, configurable: true });
        groupServiceSpy.setTeams.mockReturnValue(of(buildGroup(1, 0, [])));
        fightServiceSpy.create.mockReturnValue(of([buildFight(1, [])]));
        groupServiceSpy.getFromTournament.mockReturnValue(of([]));

        component.createGroupFight([buildTeam(1, 'Team A', [])]);

        expect(fightServiceSpy.create).toHaveBeenCalledWith(9, 0);
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoFightCreated');
    });

    it('downloads the fight summary as a PDF', () => {
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:http://localhost');

        component.downloadPDF();

        expect(fightServiceSpy.getFightSummaryPDf).toHaveBeenCalledWith(9);
        expect(window.URL.createObjectURL).toHaveBeenCalled();
    });

    it('handles keyboard shortcuts for timer and project mode', () => {
        const timerSpy = vi.spyOn(component, 'showTimer').mockReturnValue(undefined);
        const modeSpy = vi.spyOn(component, 'changeProjectMode').mockReturnValue(undefined);
        (component as any).filterInUse = false;

        component.handleKeyboardEvent({ key: 't' } as KeyboardEvent);
        expect(timerSpy).toHaveBeenCalledWith(!component.timer);

        component.handleKeyboardEvent({ key: 'Escape' } as KeyboardEvent);
        expect(modeSpy).toHaveBeenCalledWith(false);
    });

    it('finishes and reopens duels including defaults and classification paths', () => {
        const duel = buildDuel(1);
        component.groups = [buildGroup(1, 0, [buildFight(1, [duel])])];
        component.selectDuel(duel);
        duelServiceSpy.update.mockReturnValue(of(duel));
        vi.spyOn(component as any, 'generateNextFights').mockReturnValue(undefined);

        component.finishDuel();
        expect(duel.finished).toBe(true);
        expect(duel.finishedAt).toBeDefined();
        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('infoDuelFinished');

        component.unfinishDuel();
        expect(duel.finished).toBe(false);
        expect(duel.finishedAt).toBeUndefined();
    });

    it('generates next fights and finishes the tournament when none are created', () => {
        Object.defineProperty(component, 'tournamentId', { value: 9, configurable: true });
        vi.spyOn(component, 'finishTournament').mockReturnValue(undefined);
        fightServiceSpy.createNext.mockReturnValue(of([]));

        component.generateNextFights(true);

        expect(messageServiceSpy.infoMessage).toHaveBeenCalledWith('fightsEnded');
        expect(component.finishTournament).toHaveBeenCalled();
    });

    it('updates duel duration and elapsed time through the notification services', () => {
        component.selectDuel(buildDuel(1));

        component.updateDuelDuration(120);
        component.updateDuelElapsedTime(30, true);

        expect(component.selectedDuel!.totalDuration).toBe(120);
        expect(component.selectedDuel!.duration).toBe(30);
        expect(timeChangedServiceMock.isElapsedTimeChanged.value).toBe(0);
        expect(duelServiceSpy.update).toHaveBeenCalled();
    });

    it('should keep group pending while an untie is unfinished and finish it once untie is solved', () => {
        const finishedFight = buildFight(1, [buildDuel(1, true)]);
        const pendingUntie = buildDuel(2, false);
        const group = buildGroup(1, 0, [finishedFight], [pendingUntie]);

        expect(component.getGroupCardClass(group)).toBe('group-pending');

        pendingUntie.finished = true;
        expect(component.getGroupCardClass(group)).toBe('group-finished');
    });
});
