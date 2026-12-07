import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {ActivatedRoute, Router} from "@angular/router";
import {RbacService} from "../../services/rbac/rbac.service";
import {SystemOverloadService} from "../../services/notifications/system-overload.service";
import {RbacBasedComponent} from "../../components/RbacBasedComponent";
import {ParticipantStatistics} from "../../models/participant-statistics.model";
import { DatePipe, NgClass } from "@angular/common";
import {createLocaleDatePipe} from "../../utils/dates/locale-date-pipe";
import {UserSessionService} from "../../services/user-session.service";
import {RoleType} from "../../models/role-type";
import {convertDate, convertSeconds} from "../../utils/dates/date-conversor";
import {StatisticsService} from "../../services/statistics.service";
import {PieChartData} from "../../components/charts/pie-chart/pie-chart-data";
import {Score} from "../../models/score";
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {truncate} from "../../utils/maths/truncate";
import {GaugeChartData} from "../../components/charts/gauge-chart/gauge-chart-data";
import {RankingService} from "../../services/ranking.service";
import {CompetitorRanking} from "../../models/competitor-ranking";
import {AchievementsService} from "../../services/achievements.service";
import {Achievement} from "../../models/achievement.model";
import {ParticipantService} from "../../services/participant.service";
import {Participant} from "../../models/participant";
import {LoginService} from "../../services/login.service";
import {EnvironmentService} from "../../environment.service";
import { BiitProgressBarType, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import { BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatIcon } from '@angular/material/icon';
import { ProgressBarComponent } from '../../components/progress-bar/progress-bar.component';
import { PieChartComponent } from '../../components/charts/pie-chart/pie-chart.component';
import { AchievementWallComponent } from '../../components/achievement-wall/achievement-wall.component';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-participant-statistics',
    templateUrl: './participant-statistics.component.html',
    styleUrls: ['./participant-statistics.component.scss'],
    imports: [BiitProgressBarModule, TranslocoDirective, BiitIconButtonModule, MatIcon, NgClass, ProgressBarComponent, PieChartComponent, AchievementWallComponent, TranslocoPipe, HasPermissionPipe]
})
export class ParticipantStatisticsComponent extends RbacBasedComponent implements OnInit {

  pipe: DatePipe;

  private participantId: number | undefined;
  private readonly temporalToken: string | null;
  public participantStatistics: ParticipantStatistics | undefined = undefined;
  public roleTypes: RoleType[] = RoleType.toArray();
  public competitorRanking: CompetitorRanking;

  protected achievementsEnabled: boolean = this.environmentService.isAchievementsEnabled();

  public hitsTypeChartData: PieChartData;
  public receivedHitsTypeChartData: PieChartData;
  public performanceRadialData: GaugeChartData;
  public performance: [string, number][];
  public achievements: Achievement[];

  public participant: Participant;
  public yourWorstNightmare: Participant[];
  public youAreTheWorstNightmareOf: Participant[];

  protected loading: boolean = false;
  backUrl: string | null = null;
  srcTournamentId: number | null = null;

  constructor(private readonly router: Router, private readonly activatedRoute: ActivatedRoute,
              rbacService: RbacService, private readonly systemOverloadService: SystemOverloadService,
              private readonly userSessionService: UserSessionService, private readonly statisticsService: StatisticsService,
              private readonly translateService: TranslocoService, private readonly rankingService: RankingService,
              private readonly achievementService: AchievementsService, private readonly participantService: ParticipantService,
              private readonly loginService: LoginService, private readonly environmentService: EnvironmentService) {
    super(rbacService);
    const state = this.router.currentNavigation()?.extras.state;
    if (state) {
      if (state['participantId'] && !Number.isNaN(Number(state['participantId']))) {
        this.participantId = Number(state['participantId']);
      } else {
        this.goBack();
      }
    } else {
      //Gets participant from URL parameter (from QR codes).
      this.participantId = Number(this.activatedRoute.snapshot.queryParamMap.get('participantId'));
      this.temporalToken = this.activatedRoute.snapshot.queryParamMap.get('temporalToken');
      if (this.temporalToken) {
        this.loginService.logout()
      }
      if (!this.participantId || Number.isNaN(Number(this.participantId))) {
        this.goBack();
      }
    }
    this.setLocale();
  }

  private setLocale(): void {
    this.pipe = createLocaleDatePipe(this.userSessionService.getLanguage());
  }

  ngOnInit(): void {
    if (this.loginService.getJwtValue()) {
      //Already logged in.
      this.initializeData();
    } else if (this.temporalToken) {
      this.loginService.setParticipantUserSession(this.temporalToken, (): void => {
        this.initializeData();
        void this.router.navigate([]);
      });
    } else {
      this.goBack();
    }
    this.backUrl = this.activatedRoute.snapshot.queryParamMap.get('redirectUrl');
    this.srcTournamentId = Number(this.activatedRoute.snapshot.queryParamMap.get('tournamentId'));
  }

  initializeData(): void {
    if (this.participantId) {
      this.participantService.get(this.participantId).subscribe((_participant: Participant): void => {
        this.participant = _participant;
      })
      this.generateStatistics();
    } else {
      //If a participant is logged in directly to this page. Get his id.
      this.participantService.getByUsername().subscribe({
        next: (_participant: Participant): void => {
          this.participantId = _participant.id;
          this.participant = _participant;
          this.generateStatistics();
        },
        error: (): void => {
          console.error("User logged in is not a participant");
          this.goBack()
        }
      });
    }
  }

  generateStatistics(): void {
    this.systemOverloadService.isTransactionalBusy.next(true);
    this.rankingService.getCompetitorsRanking(this.participantId!).subscribe((_competitorRanking: CompetitorRanking): void => {
      this.competitorRanking = _competitorRanking;
    })
    this.statisticsService.getParticipantStatistics(this.participantId!).subscribe((_participantStatistics: ParticipantStatistics): void => {
      this.participantStatistics = ParticipantStatistics.clone(_participantStatistics);
      this.initializeScoreStatistics(this.participantStatistics);
      this.systemOverloadService.isTransactionalBusy.next(false);
    });
    this.statisticsService.getYourWorstNightmare(this.participantId!).subscribe((_yourWorstNightmare: Participant[]): void => {
      this.yourWorstNightmare = _yourWorstNightmare;
    });
    this.statisticsService.getWorstNightmareOf(this.participantId!).subscribe((_youAreTheWorstNightmareOf: Participant[]): void => {
      this.youAreTheWorstNightmareOf = _youAreTheWorstNightmareOf;
    });
    if (this.achievementsEnabled) {
      this.achievementService.getParticipantAchievements(this.participantId!).subscribe((_achievements: Achievement[]): void => {
        this.achievements = _achievements;
      });
    }
  }

  initializeScoreStatistics(participantStatistics: ParticipantStatistics): void {
    this.hitsTypeChartData = PieChartData.fromArray(this.obtainPoints(participantStatistics));
    this.receivedHitsTypeChartData = PieChartData.fromArray(this.obtainReceivedPoints(participantStatistics));
    this.performance = this.generatePerformanceStatistics(participantStatistics);
    this.performanceRadialData = GaugeChartData.fromArray(this.performance);
  }

  generatePerformanceStatistics(participantStatistics: ParticipantStatistics): [string, number][] {
    const performance: [string, number][] = [];
    performance.push(
      ['attack', truncate(participantStatistics.participantFightStatistics.getTotalHits() / (participantStatistics.participantFightStatistics.duelsNumber * 2) * 100, 2)],
      ['defense', truncate((1 - (participantStatistics.participantFightStatistics.getTotalReceivedHits() / (participantStatistics.participantFightStatistics.duelsNumber * 2))) * 100, 2)],
      ['willpower', participantStatistics.totalTournaments > 0 ?
        (participantStatistics.tournaments / participantStatistics.totalTournaments) * 100 : 0]);
    const aggressivenessMargin: number = 20;
    performance.push(
      ['aggressiveness', participantStatistics.participantFightStatistics.averageWinTime > 0 ?
        Math.min(100, truncate((1 - ((participantStatistics.participantFightStatistics.averageWinTime - aggressivenessMargin) / 180)) * 100, 2)) : 0],
      ['affection', participantStatistics.participantFightStatistics.averageLostTime > 0 ?
        Math.min(100, truncate(((participantStatistics.participantFightStatistics.averageLostTime + aggressivenessMargin) / 180) * 100, 2)) : 0]);
    return performance;
  }

  obtainPoints(participantStatistics: ParticipantStatistics): [string, number][] {
    const scores: [string, number][] = [];
    if (participantStatistics?.participantFightStatistics) {
      scores.push(
        [this.translateService.translate(Score.toCamel(Score.MEN)), participantStatistics.participantFightStatistics.menNumber ? participantStatistics.participantFightStatistics.menNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.KOTE)), participantStatistics.participantFightStatistics.koteNumber ? participantStatistics.participantFightStatistics.koteNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.DO)), participantStatistics.participantFightStatistics.doNumber ? participantStatistics.participantFightStatistics.doNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.TSUKI)), participantStatistics.participantFightStatistics.tsukiNumber ? participantStatistics.participantFightStatistics.tsukiNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.IPPON)), participantStatistics.participantFightStatistics.ipponNumber ? participantStatistics.participantFightStatistics.ipponNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.FUSEN_GACHI)), participantStatistics.participantFightStatistics.fusenGachiNumber ? participantStatistics.participantFightStatistics.fusenGachiNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.HANSOKU)), participantStatistics.participantFightStatistics.hansokuNumber ? participantStatistics.participantFightStatistics.hansokuNumber : 0]
      );
    }
    return scores;
  }

  obtainReceivedPoints(participantStatistics: ParticipantStatistics): [string, number][] {
    const scores: [string, number][] = [];
    if (participantStatistics?.participantFightStatistics) {
      scores.push(
        [this.translateService.translate(Score.toCamel(Score.MEN)), participantStatistics.participantFightStatistics.receivedMenNumber ? participantStatistics.participantFightStatistics.receivedMenNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.KOTE)), participantStatistics.participantFightStatistics.receivedKoteNumber ? participantStatistics.participantFightStatistics.receivedKoteNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.DO)), participantStatistics.participantFightStatistics.receivedDoNumber ? participantStatistics.participantFightStatistics.receivedDoNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.TSUKI)), participantStatistics.participantFightStatistics.receivedTsukiNumber ? participantStatistics.participantFightStatistics.receivedTsukiNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.IPPON)), participantStatistics.participantFightStatistics.receivedIpponNumber ? participantStatistics.participantFightStatistics.receivedIpponNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.FUSEN_GACHI)), participantStatistics.participantFightStatistics.receivedFusenGachiNumber ? participantStatistics.participantFightStatistics.receivedFusenGachiNumber : 0],
        [this.translateService.translate(Score.toCamel(Score.HANSOKU)), participantStatistics.participantFightStatistics.receivedHansokuNumber ? participantStatistics.participantFightStatistics.receivedHansokuNumber : 0]
      );
    }
    return scores;
  }

  goBack(): void {
    if (this.backUrl) {
      void this.router.navigate(['/tournaments/fights'], {state: {tournamentId: this.srcTournamentId}});
    } else {
      void this.router.navigate(['/registry/participants'], {});
    }
  }

  numberOfPerformedRoles(roleType: RoleType): number {
    if (this.participantStatistics !== undefined) {
      return this.participantStatistics.numberOfRolePerformed(roleType);
    }
    return 0;
  }

  convertSeconds(seconds: number | undefined): string {
    return convertSeconds(seconds);
  }

  convertDate(date: Date | undefined): string | null {
    return convertDate(this.pipe, date);
  }

  openParticipantFights(): void {
    if (this.participantId) {
      void this.router.navigate(['/participants/fights'], {state: {participantId: this.participantId}});
    }
  }

  protected readonly BiitProgressBarType = BiitProgressBarType;
}
