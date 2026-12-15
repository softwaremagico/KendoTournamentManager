import type { MockedObject } from "vitest";
import { ParticipantStatisticsComponent } from './participant-statistics.component';
import { RbacService } from '../../services/rbac/rbac.service';
import { ActivatedRoute, Router } from '@angular/router';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { StatisticsService } from '../../services/statistics.service';
import { UserSessionService } from '../../services/user-session.service';
import { TranslocoService } from '@jsverse/transloco';
import { RankingService } from '../../services/ranking.service';
import { AchievementsService } from '../../services/achievements.service';
import { ParticipantService } from '../../services/participant.service';
import { LoginService } from '../../services/login.service';
import { EnvironmentService } from '../../environment.service';
import { ParticipantStatistics } from '../../models/participant-statistics.model';
import { ParticipantFightStatistics } from '../../models/participant-fight-statistics.model';
import { RoleType } from '../../models/role-type';

describe('ParticipantStatisticsComponent', () => {
    let component: ParticipantStatisticsComponent;
    let routerSpy: MockedObject<Router>;
    let activatedRouteSpy: MockedObject<ActivatedRoute>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let systemOverloadServiceSpy: MockedObject<SystemOverloadService>;
    let statisticsServiceSpy: MockedObject<StatisticsService>;
    let userSessionServiceSpy: MockedObject<UserSessionService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let rankingServiceSpy: MockedObject<RankingService>;
    let achievementsServiceSpy: MockedObject<AchievementsService>;
    let participantServiceSpy: MockedObject<ParticipantService>;
    let loginServiceSpy: MockedObject<LoginService>;
    let environmentServiceSpy: MockedObject<EnvironmentService>;

    const buildParticipantStatistics = (): ParticipantStatistics => {
        const ps = new ParticipantStatistics();
        ps.tournaments = 3;
        ps.totalTournaments = 5;
        ps.participantFightStatistics = new ParticipantFightStatistics();
        ps.participantFightStatistics.duelsNumber = 10;
        ps.participantFightStatistics.menNumber = 4;
        ps.participantFightStatistics.koteNumber = 2;
        ps.participantFightStatistics.doNumber = 1;
        ps.participantFightStatistics.tsukiNumber = 0;
        ps.participantFightStatistics.ipponNumber = 0;
        ps.participantFightStatistics.fusenGachiNumber = 0;
        ps.participantFightStatistics.hansokuNumber = 1;
        ps.participantFightStatistics.averageWinTime = 45;
        ps.participantFightStatistics.averageLostTime = 60;
        return ps;
    };

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        // Router.currentNavigation() is a signal, so the spy provides the callable directly.
        (routerSpy as any).currentNavigation = () => ({
            extras: { state: { participantId: 42 } }
        });
        activatedRouteSpy = {
            snapshot: {
                queryParamMap: {
                    get: vi.fn().mockName('get').mockReturnValue(null)
                }
            }
        } as unknown as MockedObject<ActivatedRoute>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        systemOverloadServiceSpy = {
            isTransactionalBusy: { next: vi.fn().mockName('next') }
        } as unknown as MockedObject<SystemOverloadService>;
        statisticsServiceSpy = {
            getParticipantStatistics: vi.fn().mockName("StatisticsService.getParticipantStatistics"),
            getYourWorstNightmare: vi.fn().mockName("StatisticsService.getYourWorstNightmare"),
            getWorstNightmareOf: vi.fn().mockName("StatisticsService.getWorstNightmareOf")
        } as unknown as MockedObject<StatisticsService>;
        userSessionServiceSpy = {
            getLanguage: vi.fn().mockName("UserSessionService.getLanguage")
        } as unknown as MockedObject<UserSessionService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        rankingServiceSpy = {
            getCompetitorsRanking: vi.fn().mockName("RankingService.getCompetitorsRanking")
        } as unknown as MockedObject<RankingService>;
        achievementsServiceSpy = {
            getParticipantAchievements: vi.fn().mockName("AchievementsService.getParticipantAchievements")
        } as unknown as MockedObject<AchievementsService>;
        participantServiceSpy = {
            get: vi.fn().mockName("ParticipantService.get"),
            getByUsername: vi.fn().mockName("ParticipantService.getByUsername")
        } as unknown as MockedObject<ParticipantService>;
        loginServiceSpy = {
            isLoggedIn: vi.fn().mockName("LoginService.isLoggedIn"),
            logout: vi.fn().mockName("LoginService.logout"),
            setParticipantUserSession: vi.fn().mockName("LoginService.setParticipantUserSession")
        } as unknown as MockedObject<LoginService>;
        environmentServiceSpy = {
            isAchievementsEnabled: vi.fn().mockName("EnvironmentService.isAchievementsEnabled")
        } as unknown as MockedObject<EnvironmentService>;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        userSessionServiceSpy.getLanguage.mockReturnValue('en');
        translocoServiceSpy.translate.mockReturnValue('translated');
        environmentServiceSpy.isAchievementsEnabled.mockReturnValue(false);
        loginServiceSpy.isLoggedIn.mockReturnValue(true);

        component = new ParticipantStatisticsComponent(routerSpy, activatedRouteSpy, rbacServiceSpy, systemOverloadServiceSpy, userSessionServiceSpy, statisticsServiceSpy, translocoServiceSpy, rankingServiceSpy, achievementsServiceSpy, participantServiceSpy, loginServiceSpy, environmentServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should read participantId from router state in constructor', () => {
        expect((component as any).participantId).toBe(42);
    });

    it('should navigate back to participants when state has invalid participantId', () => {
        (routerSpy as any).currentNavigation = () => ({
            extras: { state: { participantId: 'invalid_id' } }
        });

        component = new ParticipantStatisticsComponent(routerSpy, activatedRouteSpy, rbacServiceSpy, systemOverloadServiceSpy, userSessionServiceSpy, statisticsServiceSpy, translocoServiceSpy, rankingServiceSpy, achievementsServiceSpy, participantServiceSpy, loginServiceSpy, environmentServiceSpy);

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/registry/participants'], {});
    });

    it('should initialize data on ngOnInit when JWT is valid', () => {
        loginServiceSpy.isLoggedIn.mockReturnValue(true);
        vi.spyOn(component, 'initializeData').mockReturnValue(undefined);

        component.ngOnInit();

        expect(component.initializeData).toHaveBeenCalled();
    });

    it('should set locale to German DatePipe when language is de', () => {
        userSessionServiceSpy.getLanguage.mockReturnValue('de');

        component = new ParticipantStatisticsComponent(routerSpy, activatedRouteSpy, rbacServiceSpy, systemOverloadServiceSpy, userSessionServiceSpy, statisticsServiceSpy, translocoServiceSpy, rankingServiceSpy, achievementsServiceSpy, participantServiceSpy, loginServiceSpy, environmentServiceSpy);

        expect((component.pipe as any).locale).toBe('de');
    });

    it('should initialize score statistics with participant stats', () => {
        const ps = buildParticipantStatistics();

        (component as any).initializeScoreStatistics(ps);

        expect(component.hitsTypeChartData).toBeTruthy();
        expect(component.receivedHitsTypeChartData).toBeTruthy();
        expect(component.performance).toBeTruthy();
        expect(component.performanceRadialData).toBeTruthy();
    });

    it('should calculate performance statistics from participant stats', () => {
        const ps = buildParticipantStatistics();
        ps.participantFightStatistics.duelsNumber = 10;
        ps.participantFightStatistics.menNumber = 5;
        ps.participantFightStatistics.receivedMenNumber = 3;

        const performance = (component as any).generatePerformanceStatistics(ps);

        expect(performance).toHaveLength(5);
        expect(performance[0][0]).toBe('attack');
        expect(performance[1][0]).toBe('defense');
        expect(performance[2][0]).toBe('willpower');
        expect(performance[3][0]).toBe('aggressiveness');
        expect(performance[4][0]).toBe('affection');
    });

    it('should obtain points array from participant fight statistics', () => {
        const ps = buildParticipantStatistics();
        ps.participantFightStatistics.menNumber = 5;

        const points = (component as any).obtainPoints(ps);

        expect(points).toHaveLength(7);
        expect(points[0][1]).toBe(5);
    });

    it('should obtain received points array from participant fight statistics', () => {
        const ps = buildParticipantStatistics();
        ps.participantFightStatistics.receivedMenNumber = 3;
        ps.participantFightStatistics.receivedKoteNumber = 1;

        const received = (component as any).obtainReceivedPoints(ps);

        expect(received).toHaveLength(7);
        expect(received[0][1]).toBe(3);
    });

    it('should default missing point counters to zero', () => {
        const ps = buildParticipantStatistics();
        const statistics = ps.participantFightStatistics;
        statistics.menNumber = undefined as any;
        statistics.koteNumber = undefined as any;
        statistics.doNumber = undefined as any;
        statistics.tsukiNumber = undefined as any;
        statistics.ipponNumber = undefined as any;
        statistics.fusenGachiNumber = undefined as any;
        statistics.hansokuNumber = undefined as any;
        statistics.receivedMenNumber = undefined as any;
        statistics.receivedKoteNumber = undefined as any;
        statistics.receivedDoNumber = undefined as any;
        statistics.receivedTsukiNumber = undefined as any;
        statistics.receivedIpponNumber = undefined as any;
        statistics.receivedFusenGachiNumber = undefined as any;
        statistics.receivedHansokuNumber = undefined as any;

        const points = (component as any).obtainPoints(ps) as [
            string,
            number
        ][];
        const received = (component as any).obtainReceivedPoints(ps) as [
            string,
            number
        ][];

        expect(points.every(([, value]) => value === 0)).toBe(true);
        expect(received.every(([, value]) => value === 0)).toBe(true);
    });

    it('should return zero performance willpower when no tournaments', () => {
        const ps = buildParticipantStatistics();
        ps.totalTournaments = 0;

        const performance = (component as any).generatePerformanceStatistics(ps);

        expect(performance[2][1]).toBe(0);
    });

    it('should return zero aggressiveness when averageWinTime is zero', () => {
        const ps = buildParticipantStatistics();
        ps.participantFightStatistics.averageWinTime = 0;

        const performance = (component as any).generatePerformanceStatistics(ps);

        expect(performance[3][1]).toBe(0);
    });

    it('should navigate to the tournament fights on goBack when a backUrl is set', () => {
        (component as any).backUrl = '/tournaments';
        (component as any).srcTournamentId = 7;

        component.goBack();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/tournaments/fights'], { state: { tournamentId: 7 } });
    });

    it('should navigate to registry/participants on goBack without backUrl', () => {
        component.goBack();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/registry/participants'], {});
    });

    it('should open participant fights and navigate to fights view', () => {
        component.openParticipantFights();

        expect(routerSpy.navigate).toHaveBeenCalledWith(['/participants/fights'], { state: { participantId: 42 } });
    });

    it('should not navigate when participantId is undefined in openParticipantFights', () => {
        (component as any).participantId = undefined;

        component.openParticipantFights();

        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('should return zero numberOfPerformedRoles when participantStatistics is undefined', () => {
        component.participantStatistics = undefined;

        const count = component.numberOfPerformedRoles(RoleType.COMPETITOR);

        expect(count).toBe(0);
    });
});
