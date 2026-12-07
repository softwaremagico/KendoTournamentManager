import {ChangeDetectionStrategy, AfterViewInit, Component, OnDestroy, ViewChild} from '@angular/core';
import {RbacBasedComponent} from "../../components/RbacBasedComponent";
import {Router} from "@angular/router";
import {RbacService} from "../../services/rbac/rbac.service";
import {SystemOverloadService} from "../../services/notifications/system-overload.service";
import {PieChartData} from "../../components/charts/pie-chart/pie-chart-data";
import {Score} from "../../models/score";
import {LineChartData, LineChartDataElement} from "../../components/charts/line-chart/line-chart-data";
import {
  StackedBarChartData,
  StackedBarChartDataElement
} from "../../components/charts/stacked-bars-chart/stacked-bars-chart-data";
import {GaugeChartData} from "../../components/charts/gauge-chart/gauge-chart-data";
import {StatisticsService} from "../../services/statistics.service";
import {TournamentStatistics} from "../../models/tournament-statistics.model";
import {DatePipe} from "@angular/common";
import {createLocaleDatePipe} from "../../utils/dates/locale-date-pipe";
import {UserSessionService} from "../../services/user-session.service";
import {RoleType} from "../../models/role-type";
import {ScoreOfCompetitor} from "../../models/score-of-competitor";
import {RankingService} from "../../services/ranking.service";
import {NameUtilsService} from "../../services/name-utils.service";
import {ScoreOfTeam} from "../../models/score-of-team";
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {LineChartComponent} from "../../components/charts/line-chart/line-chart.component";
import {StackedBarsChartComponent} from "../../components/charts/stacked-bars-chart/stacked-bars-chart.component";
import {truncate} from "../../utils/maths/truncate";
import {convertDate, convertSeconds} from "../../utils/dates/date-conversor";
import {Achievement} from "../../models/achievement.model";
import {AchievementsService} from "../../services/achievements.service";
import {Tournament} from "../../models/tournament";
import {TournamentService} from "../../services/tournament.service";
import {EnvironmentService} from "../../environment.service";
import { MatSpinnerOverlayComponent } from '../../components/mat-spinner-overlay/mat-spinner-overlay.component';
import { BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatIcon } from '@angular/material/icon';
import { GaugeChartComponent } from '../../components/charts/gauge-chart/gauge-chart.component';
import { PieChartComponent } from '../../components/charts/pie-chart/pie-chart.component';
import { AchievementWallComponent } from '../../components/achievement-wall/achievement-wall.component';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-tournament-statistics',
    templateUrl: './tournament-statistics.component.html',
    styleUrls: ['./tournament-statistics.component.scss'],
    imports: [MatSpinnerOverlayComponent, TranslocoDirective, BiitIconButtonModule, MatIcon, GaugeChartComponent, PieChartComponent, StackedBarsChartComponent, LineChartComponent, AchievementWallComponent, TranslocoPipe, HasPermissionPipe]
})
export class TournamentStatisticsComponent extends RbacBasedComponent implements OnDestroy, AfterViewInit {

  pipe: DatePipe;

  public scoreTypeChartData: PieChartData;

  public timeByTournament: LineChartData = new LineChartData();
  public teamSizeByTournament: LineChartData = new LineChartData();
  public participantsByTournament: StackedBarChartData = new StackedBarChartData();
  public hitsByTournament: StackedBarChartData = new StackedBarChartData();
  public fightsOverData: GaugeChartData;

  protected achievementsEnabled: boolean = this.environmentService.isAchievementsEnabled();

  private readonly tournamentId: number | undefined;
  public tournamentStatistics: TournamentStatistics | undefined = undefined;
  public roleTypes: RoleType[] = RoleType.toArray();
  competitorsScore: ScoreOfCompetitor[];
  teamScores: ScoreOfTeam[];

  public achievements: Achievement[];

  @ViewChild('timeByTournamentChart')
  timeByTournamentChart: LineChartComponent;

  @ViewChild('participantsByTournamentChart')
  participantsByTournamentChart: StackedBarsChartComponent;

  @ViewChild('hitsByTournamentChart')
  hitsByTournamentChart: StackedBarsChartComponent;

  @ViewChild('timeSizeByTournamentChart')
  timeSizeByTournamentChart: LineChartComponent;

  public tournament: Tournament;


  constructor(private readonly router: Router, rbacService: RbacService, private readonly systemOverloadService: SystemOverloadService,
              private readonly statisticsService: StatisticsService, private readonly userSessionService: UserSessionService,
              private readonly rankingService: RankingService, private readonly nameUtilsService: NameUtilsService,
              private readonly translateService: TranslocoService, private readonly achievementService: AchievementsService,
              private readonly tournamentService: TournamentService, private readonly environmentService: EnvironmentService) {
    super(rbacService);
    const state = this.router.currentNavigation()?.extras.state ?? history.state;
    if (state) {
      if (state['tournamentId'] && !Number.isNaN(Number(state['tournamentId']))) {
        this.tournamentId = Number(state['tournamentId']);
      } else {
        this.goBackToTournament();
      }
    } else {
      this.goBackToTournament();
    }
    this.setLocale();
  }

  private setLocale(): void {
    this.pipe = createLocaleDatePipe(this.userSessionService.getLanguage());
  }

  ngAfterViewInit(): void {
    if (this.tournamentId) {
      this.tournamentService.get(this.tournamentId).subscribe((_tournament: Tournament): void => {
        this.tournament = _tournament;
      })
    }
    this.generateStatistics();
    this.generateCompetitorsRanking();
  }


  generateStatistics(): void {
    this.systemOverloadService.isTransactionalBusy.next(true);
    this.statisticsService.getTournamentStatistics(this.tournamentId!).subscribe((tournamentStatistics: TournamentStatistics) => {
      this.tournamentStatistics = TournamentStatistics.clone(tournamentStatistics);
      this.initializeScoreStatistics(this.tournamentStatistics);
      this.initializeFightsOverStatistics(this.tournamentStatistics);
      this.generateStackedStatistics(this.tournamentStatistics);
      this.generatePreviousTournamentsStatistics(this.tournamentStatistics.tournamentId);
      if (tournamentStatistics?.teamSize > 1) {
        this.generateTeamsRanking();
      }
      this.systemOverloadService.isTransactionalBusy.next(false);
    });
    if (this.achievementsEnabled) {
      this.achievementService.getTournamentAchievements(this.tournamentId!).subscribe((_achievements: Achievement[]): void => {
        this.achievements = _achievements;
      });
    }
  }

  generatePreviousTournamentsStatistics(tournamentId: number): void {
    if (tournamentId) {
      this.statisticsService.getPreviousTournamentStatistics(tournamentId, 5)
        .subscribe((tournamentStatistics: TournamentStatistics[]): void => {
          if (tournamentStatistics) {
            for (let tournamentStatistic of tournamentStatistics) {
              if (tournamentStatistic && tournamentStatistic.tournamentId !== tournamentId) {
                this.generateStackedStatistics(TournamentStatistics.clone(tournamentStatistic));
              }
            }
          }
        });
    }
  }

  generateStackedStatistics(tournamentStatistics: TournamentStatistics): void {
    this.generateParticipantsByTournamentStatistics(tournamentStatistics);
    this.generateTeamSizeByTournamentStatistics(tournamentStatistics);
    this.generateHitsByTournamentStatistics(tournamentStatistics);
    this.generateTimeByTournamentStatistics(tournamentStatistics);
  }

  generateParticipantsByTournamentStatistics(tournamentStatistics: TournamentStatistics): void {
    this.participantsByTournament.elements.unshift(new StackedBarChartDataElement(this.obtainParticipants(tournamentStatistics), this.getLabel(tournamentStatistics.tournamentName)));
    this.participantsByTournamentChart.update(this.participantsByTournament);
  }

  generateTeamSizeByTournamentStatistics(tournamentStatistics: TournamentStatistics): void {
    //Team Size
    if (!this.teamSizeByTournament.elements[0]) {
      this.teamSizeByTournament.elements[0] = new LineChartDataElement();
      this.teamSizeByTournament.elements[0].name = this.translateService.translate('teamSize');
    }
    this.teamSizeByTournament.elements[0].points.unshift(this.obtainTeamSize(tournamentStatistics));

    //Total Teams
    if (!this.teamSizeByTournament.elements[1]) {
      this.teamSizeByTournament.elements[1] = new LineChartDataElement();
      this.teamSizeByTournament.elements[1].name = this.translateService.translate('teams');
    }
    this.teamSizeByTournament.elements[1].points.unshift(this.obtainTeams(tournamentStatistics));

    this.timeSizeByTournamentChart.update(this.teamSizeByTournament);
  }

  generateHitsByTournamentStatistics(tournamentStatistics: TournamentStatistics): void {
    this.hitsByTournament.elements.unshift(new StackedBarChartDataElement(this.obtainPoints(tournamentStatistics), this.getLabel(tournamentStatistics.tournamentName)));
    this.hitsByTournamentChart.update(this.hitsByTournament);
  }

  generateTimeByTournamentStatistics(tournamentStatistics: TournamentStatistics): void {
    //Fight time
    if (!this.timeByTournament.elements[0]) {
      this.timeByTournament.elements[0] = new LineChartDataElement();
      this.timeByTournament.elements[0].name = this.translateService.translate('fightsDuration');
    }
    this.timeByTournament.elements[0].points.unshift(this.obtainTimes(tournamentStatistics));

    //Tournament time
    if (!this.timeByTournament.elements[1]) {
      this.timeByTournament.elements[1] = new LineChartDataElement();
      this.timeByTournament.elements[1].name = this.translateService.translate('tournamentActiveTime');
    }
    this.timeByTournament.elements[1].points.unshift(this.obtainTournamentTimes(tournamentStatistics));


    this.timeByTournamentChart.update(this.timeByTournament);
  }

  generateCompetitorsRanking(): void {
    if (this.tournamentId) {
      this.rankingService.getCompetitorsScoreRankingByTournament(this.tournamentId).subscribe((competitorsScore: ScoreOfCompetitor[]): void => {
        this.competitorsScore = competitorsScore;
      });
    }
  }

  getCompetitorRanking(scoreOfCompetitor: ScoreOfCompetitor): string {
    if (scoreOfCompetitor?.competitor) {
      return this.nameUtilsService.getDisplayName(scoreOfCompetitor.competitor, 1800);
    }
    return "";
  }

  generateTeamsRanking(): void {
    if (this.tournamentId) {
      this.rankingService.getTeamsScoreRankingByTournament(this.tournamentId).subscribe((scoresOfTeams: ScoreOfTeam[]): void => {
        this.teamScores = scoresOfTeams;
      });
    }
  }

  getTeamsRanking(scoreOfTeam: ScoreOfTeam): string {
    if (scoreOfTeam?.team) {
      return scoreOfTeam.team.name;
    }
    return "";
  }

  goBackToTournament(): void {
    void this.router.navigate(['/tournaments'], {});
  }

  initializeScoreStatistics(tournamentStatistics: TournamentStatistics): void {
    this.scoreTypeChartData = PieChartData.fromArray(this.obtainPoints(tournamentStatistics));
  }

  obtainParticipants(tournamentStatistics: TournamentStatistics): [string, number][] {
    if (!tournamentStatistics) {
      return [];
    }
    return [
      [this.translateService.translate(RoleType.COMPETITOR.toLowerCase()), tournamentStatistics.numberOfParticipantsByRole(RoleType.COMPETITOR)],
      [this.translateService.translate(RoleType.REFEREE.toLowerCase()), tournamentStatistics.numberOfParticipantsByRole(RoleType.REFEREE)],
      [this.translateService.translate(RoleType.ORGANIZER.toLowerCase()), tournamentStatistics.numberOfParticipantsByRole(RoleType.ORGANIZER)],
      [this.translateService.translate(RoleType.VOLUNTEER.toLowerCase()), tournamentStatistics.numberOfParticipantsByRole(RoleType.VOLUNTEER)],
      [this.translateService.translate(RoleType.PRESS.toLowerCase()), tournamentStatistics.numberOfParticipantsByRole(RoleType.PRESS)]
    ];
  }

  obtainPoints(tournamentStatistics: TournamentStatistics): [string, number][] {
    if (!tournamentStatistics?.tournamentFightStatistics) {
      return [];
    }
    const fightStatistics = tournamentStatistics.tournamentFightStatistics;
    return [
      [this.translateService.translate(Score.toCamel(Score.MEN)), fightStatistics.menNumber ? fightStatistics.menNumber : 0],
      [this.translateService.translate(Score.toCamel(Score.KOTE)), fightStatistics.koteNumber ? fightStatistics.koteNumber : 0],
      [this.translateService.translate(Score.toCamel(Score.DO)), fightStatistics.doNumber ? fightStatistics.doNumber : 0],
      [this.translateService.translate(Score.toCamel(Score.TSUKI)), fightStatistics.tsukiNumber ? fightStatistics.tsukiNumber : 0],
      [this.translateService.translate(Score.toCamel(Score.IPPON)), fightStatistics.ipponNumber ? fightStatistics.ipponNumber : 0],
      [this.translateService.translate(Score.toCamel(Score.FUSEN_GACHI)), fightStatistics.fusenGachiNumber ? fightStatistics.fusenGachiNumber : 0],
      [this.translateService.translate(Score.toCamel(Score.HANSOKU)), fightStatistics.hansokuNumber ? fightStatistics.hansokuNumber : 0]
    ];
  }

  obtainTimes(tournamentStatistics: TournamentStatistics): [string, number] {
    let times: [string, number];
    if (tournamentStatistics.tournamentFightStatistics?.fightsFinishedAt && tournamentStatistics.tournamentFightStatistics?.fightsStartedAt &&
      tournamentStatistics.tournamentFightStatistics?.fightsFinishedAt && tournamentStatistics.tournamentFightStatistics?.fightsStartedAt) {
      //Time in minutes.
      times = [this.getLabel(tournamentStatistics.tournamentName), Math.max(0, truncate((new Date(tournamentStatistics.tournamentFightStatistics.fightsFinishedAt).getTime() -
        new Date(tournamentStatistics.tournamentFightStatistics.fightsStartedAt).getTime()) / (1000 * 60), 2))];
    } else {
      times = [this.getLabel(tournamentStatistics.tournamentName), 0];
    }
    return times;
  }

  obtainTeamSize(tournamentStatistics: TournamentStatistics): [string, number] {
    let sizes: [string, number];
    if (tournamentStatistics.teamSize) {
      //Time in minutes.
      sizes = [this.getLabel(tournamentStatistics.tournamentName), tournamentStatistics.teamSize];
    } else {
      sizes = [this.getLabel(tournamentStatistics.tournamentName), 0];
    }
    return sizes;
  }

  obtainTeams(tournamentStatistics: TournamentStatistics): [string, number] {
    let sizes: [string, number];
    if (tournamentStatistics.teamSize) {
      //Time in minutes.
      sizes = [this.getLabel(tournamentStatistics.tournamentName), tournamentStatistics.numberOfTeams];
    } else {
      sizes = [this.getLabel(tournamentStatistics.tournamentName), 0];
    }
    return sizes;
  }

  obtainTournamentTimes(tournamentStatistics: TournamentStatistics): [string, number] {
    let times: [string, number];
    if (tournamentStatistics.tournamentFinishedAt && tournamentStatistics.tournamentCreatedAt) {
      //Time in minutes.
      times = [this.getLabel(tournamentStatistics.tournamentName), Math.max(0, truncate((new Date(tournamentStatistics.tournamentFinishedAt).getTime() -
        new Date(tournamentStatistics.tournamentCreatedAt).getTime()) / (1000 * 60), 2))];
    } else {
      times = [this.getLabel(tournamentStatistics.tournamentName), 0];
    }
    return times;
  }

  initializeFightsOverStatistics(tournamentStatistics: TournamentStatistics): void {
    const progress: number = (tournamentStatistics.tournamentFightStatistics?.fightsFinished / tournamentStatistics.tournamentFightStatistics?.fightsNumber) * 100;
    this.fightsOverData = GaugeChartData.fromArray([[this.translateService.translate('fightsFinished'),
      Number.isNaN(progress) ? 0 : progress]]);
  }

  convertSeconds(seconds: number | undefined): string {
    return convertSeconds(seconds);
  }

  convertDate(date: Date | undefined): string | null {
    return convertDate(this.pipe, date);
  }

  numberOfParticipantsByRole(roleType: RoleType): number {
    if (this.tournamentStatistics !== undefined) {
      return this.tournamentStatistics.numberOfParticipantsByRole(roleType);
    }
    return 0;
  }

  getLabel(label: string): string {
    //I know, this is only for me
    label = label.replace("Liga Interna", "").trim();
    if (label.length > 15) {
      return label.split(/\s/)
        .reduce((accumulator, word) => accumulator + word.charAt(0) + ". ", '');
    }
    return label;
  }


  protected readonly undefined = undefined;
}
