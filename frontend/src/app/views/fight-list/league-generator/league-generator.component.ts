import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Action} from "../../../action";
import {Tournament} from "../../../models/tournament";
import {TeamListData} from "../../../components/basic/team-list/team-list-data";
import {TeamService} from "../../../services/team.service";
import { CdkDragDrop, transferArrayItem, CdkDropListGroup, CdkDropList } from "@angular/cdk/drag-drop";
import {Team} from "../../../models/team";
import {RbacBasedComponent} from "../../../components/RbacBasedComponent";
import {RbacService} from "../../../services/rbac/rbac.service";
import {TournamentType} from "../../../models/tournament-type";
import {UntypedFormControl} from "@angular/forms";
import {TournamentExtendedPropertiesService} from "../../../services/tournament-extended-properties.service";
import {TournamentExtraPropertyKey} from "../../../models/tournament-extra-property-key";
import {TournamentExtendedProperty} from "../../../models/tournament-extended-property.model";
import {MessageService} from "../../../services/message.service";
import {DrawResolution} from "../../../models/draw-resolution";
import {MatSlideToggleChange} from "@angular/material/slide-toggle";
import {LeagueFightsOrder} from "../../../models/league-fights-order";
import {Participant} from "../../../models/participant";
import {ScoreOfCompetitor} from "../../../models/score-of-competitor";
import {RankingService} from "../../../services/ranking.service";
import { BiitProgressBarType, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import {takeUntil} from "rxjs";
import {random} from "../../../utils/random/random";
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { TeamListComponent } from '../../../components/basic/team-list/team-list.component';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { TeamCardComponent } from '../../../components/team-card/team-card.component';
import { MatTooltip } from '@angular/material/tooltip';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { TournamentExtraPropertiesFormComponent } from '../../../forms/tournament-extra-properties-form/tournament-extra-properties-form.component';
import { HasPermissionPipe } from '../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'league-generator',
    templateUrl: './league-generator.component.html',
    styleUrls: ['./league-generator.component.scss'],
    imports: [TranslocoDirective, BiitProgressBarModule, CdkDropListGroup, CdkDropList, TeamListComponent, BiitIconButtonModule, TeamCardComponent, BiitButtonModule, MatTooltip, BiitPopupModule, TournamentExtraPropertiesFormComponent, TranslocoPipe, HasPermissionPipe]
})
export class LeagueGeneratorComponent extends RbacBasedComponent implements OnInit {

  @Input()
  tournament: Tournament;
  @Output()
  closed: EventEmitter<Team[]> = new EventEmitter<Team[]>();

  teamListData: TeamListData = new TeamListData();
  teams: Team[];
  title: string;
  action: Action;
  teamsOrder: Team[] = [];
  drawResolution: DrawResolution[];
  avoidDuplicates = new UntypedFormControl('', []);

  //Enable
  canMaximizeFights: boolean;
  needsDrawResolution: boolean;
  needsFifoWinner: boolean;
  canAvoidDuplicatedFights: boolean;

  //Values
  areFightsMaximized: boolean;
  firstInFirstOut: boolean;
  selectedDrawResolution: DrawResolution;
  avoidDuplicatedFights: boolean;
  loadingGlobal: boolean = false;

  protected openExtraProperties: boolean = false;

  constructor(private readonly teamService: TeamService, rbacService: RbacService,
              private readonly tournamentExtendedPropertiesService: TournamentExtendedPropertiesService,
              private readonly messageService: MessageService, private readonly rankingService: RankingService) {
    super(rbacService);
    this.defaultPropertiesValue();
  }

  private initTournament(): void {
    if (this.tournament.type === TournamentType.KING_OF_THE_MOUNTAIN) {
      this.drawResolution = DrawResolution.toArray();
    } else if (this.tournament.type === TournamentType.BUBBLE_SORT) {
      this.drawResolution = [DrawResolution.OLDEST_ELIMINATED, DrawResolution.NEWEST_ELIMINATED];
    } else {
      this.drawResolution = [];
    }

    this.canMaximizeFights = TournamentType.canMaximizeFights(this.tournament.type);
    this.needsDrawResolution = TournamentType.needsDrawResolution(this.tournament.type);
    this.needsFifoWinner = TournamentType.needsFifoWinner(this.tournament.type);
    this.canAvoidDuplicatedFights = TournamentType.avoidsDuplicatedFights(this.tournament.type);
  }

  ngOnInit(): void {
    this.initTournament();
    if (this.canMaximizeFights || this.needsDrawResolution || this.needsFifoWinner) {
      this.tournamentExtendedPropertiesService.getByTournament(this.tournament).pipe(takeUntil(this.destroySubject)).subscribe((_tournamentSelection: TournamentExtendedProperty[]): void => {
        if (_tournamentSelection) {
          for (const _tournamentProperty of _tournamentSelection) {
            if (_tournamentProperty.propertyKey === TournamentExtraPropertyKey.KING_DRAW_RESOLUTION) {
              this.selectedDrawResolution = DrawResolution.getByKey(_tournamentProperty.propertyValue);
            }
            if (_tournamentProperty.propertyKey === TournamentExtraPropertyKey.MAXIMIZE_FIGHTS) {
              this.areFightsMaximized = (_tournamentProperty.propertyValue.toLowerCase() === "true");
            }
            if (_tournamentProperty.propertyKey === TournamentExtraPropertyKey.LEAGUE_FIGHTS_ORDER_GENERATION) {
              this.firstInFirstOut = (_tournamentProperty.propertyValue.toUpperCase() === LeagueFightsOrder.FIFO);
            }
          }
        }
      });
    }

    this.teamService.getFromTournament(this.tournament).pipe(takeUntil(this.destroySubject)).subscribe((_teams: Team[]): void => {
      if (_teams) {
        _teams.sort(function (a: Team, b: Team) {
          return a.name.localeCompare(b.name);
        });
      }
      this.teams = _teams;
      this.teamListData.teams = _teams;
      this.teamListData.filteredTeams = _teams;
    });
    this.avoidDuplicates.valueChanges.pipe(takeUntil(this.destroySubject)).subscribe(avoidDuplicates => {
      const tournamentProperty: TournamentExtendedProperty = new TournamentExtendedProperty();
      tournamentProperty.tournament = this.tournament;
      tournamentProperty.propertyValue = !avoidDuplicates + "";
      tournamentProperty.propertyKey = TournamentExtraPropertyKey.MAXIMIZE_FIGHTS;
      this.tournamentExtendedPropertiesService.update(tournamentProperty).pipe(takeUntil(this.destroySubject)).subscribe((): void => {
        this.messageService.infoMessage('infoTournamentUpdated');
      });
    });
  }

  defaultPropertiesValue(): void {
    this.areFightsMaximized = TournamentExtraPropertyKey.getDefaultMaximizedFights();
    this.selectedDrawResolution = TournamentExtraPropertyKey.getDefaultKingDrawResolutions();
    this.firstInFirstOut = TournamentExtraPropertyKey.getDefaultLeagueFightsOrderGeneration();
    this.avoidDuplicatedFights = TournamentExtraPropertyKey.avoidDuplicateFightsGeneration();
  }

  private persistTournamentProperty(propertyKey: TournamentExtraPropertyKey, propertyValue: string): void {
    const tournamentProperty: TournamentExtendedProperty = new TournamentExtendedProperty();
    tournamentProperty.tournament = this.tournament;
    tournamentProperty.propertyValue = propertyValue;
    tournamentProperty.propertyKey = propertyKey;
    this.tournamentExtendedPropertiesService.update(tournamentProperty).pipe(takeUntil(this.destroySubject)).subscribe((): void => {
      this.messageService.infoMessage('infoTournamentUpdated');
    });
  }

  acceptAction() {
    this.closed.emit(this.teamsOrder);
  }

  cancelDialog() {
    this.closed.emit([]);
  }

  private transferCard(event: CdkDragDrop<Team[], any>): Team {
    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
    return event.container.data[event.currentIndex];
  }

  removeTeam(event: CdkDragDrop<Team[], any>): void {
    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
    this.teamListData.filteredTeams.sort((a: Team, b: Team) => a.name.localeCompare(b.name));
    this.teamListData.teams.sort((a: Team, b: Team) => a.name.localeCompare(b.name));
  }

  dropTeam(event: CdkDragDrop<Team[], any>): void {
    const team: Team = this.transferCard(event);
    if (this.teamListData.teams.includes(team)) {
      this.teamListData.teams.splice(this.teamListData.teams.indexOf(team), 1);
    }
    if (this.teamListData.filteredTeams.includes(team)) {
      this.teamListData.filteredTeams.splice(this.teamListData.filteredTeams.indexOf(team), 1);
    }
  }

  sortedTeams(): void {
    this.teamsOrder.push(...this.teamListData.teams);
    this.teamsOrder.sort(function (a: Team, b: Team) {
      return a.name.localeCompare(b.name);
    });
    this.teamListData.filteredTeams.splice(0, this.teamListData.filteredTeams.length);
    this.teamListData.teams.splice(0, this.teamListData.teams.length);
  }

  randomTeams(): void {
    this.teamListData.teams.push(...this.teamsOrder);
    this.teamsOrder = [];
    while (this.teamListData.teams.length > 0) {
      const team: Team = this.getRandomTeam(this.teamListData.teams);
      this.teamsOrder.push(team);
    }
  }

  getRandomTeam(teams: Team[]): Team {
    const selected: number = Math.floor(random() * teams.length);
    const team: Team = teams[selected];
    teams.splice(selected, 1);
    return team;
  }

  balancedTeams(): void {
    let participants: (Participant | undefined)[] = this.teams.flatMap((team: Team) => team.members);

    this.rankingService.getCompetitorsGlobalScoreRanking(participants, undefined).pipe(takeUntil(this.destroySubject)).subscribe((_scoreRanking: ScoreOfCompetitor[]): void => {
      const sortedParticipants: Participant[] = _scoreRanking.map((scoreOfCompetitor: ScoreOfCompetitor) => scoreOfCompetitor.competitor);
      //Get Teams classification by members index.
      const teamsScore: Map<number, Team> = new Map();
      for (let team of this.teams) {
        //Accumulate the index of each member. Lower member means better participant statistics.
        let score: number = 0;
        for (let member of team.members) {
          if (member !== undefined) {
            score += sortedParticipants.indexOf(<Participant>sortedParticipants.find(p => p.id === member?.id));
          }
        }
        //Ensure not collides.
        while (teamsScore.get(score)) {
          score++;
        }
        teamsScore.set(score, team);
      }

      //Sort map and assign:
      this.teamsOrder = [];
      const sortedTeams: Map<number, Team> = new Map([...teamsScore.entries()].sort(
        (a: [number, Team], b: [number, Team]) => a[0] - b[0]));
      this.teamsOrder.push(...sortedTeams.values());
      this.teamListData.teams = [];
      this.teamListData.filteredTeams = [];
      if (this.tournament.type === TournamentType.SENBATSU) {
        const reversedTeams: Team[] = [...this.teamsOrder].reverse();
        this.teamsOrder = reversedTeams;
      }
    });
  }

  reverseTeams(): void {
    const reversedTeams: Team[] = [...this.teamsOrder].reverse();
    this.teamsOrder = reversedTeams;
  }


  getDrawResolutionTranslationTag(drawResolution: DrawResolution): string {
    if (!drawResolution) {
      return "";
    }
    return DrawResolution.toCamel(drawResolution);
  }

  getDrawResolutionHintTag(drawResolution: DrawResolution): string {
    if (!drawResolution) {
      return "";
    }
    return DrawResolution.toCamel(drawResolution) + "Hint";
  }

  maxFightsToggle($event: MatSlideToggleChange): void {
    this.persistTournamentProperty(TournamentExtraPropertyKey.MAXIMIZE_FIGHTS, $event.checked + '');
  }

  selectDrawResolution(drawResolution: DrawResolution): void {
    this.selectedDrawResolution = drawResolution;
    this.persistTournamentProperty(TournamentExtraPropertyKey.KING_DRAW_RESOLUTION, drawResolution);
  }

  fifoToggle($event: MatSlideToggleChange): void {
    this.persistTournamentProperty(TournamentExtraPropertyKey.LEAGUE_FIGHTS_ORDER_GENERATION, $event.checked ? LeagueFightsOrder.FIFO : LeagueFightsOrder.LIFO);
  }

  avoidDuplicatesToggle($event: MatSlideToggleChange): void {
    this.persistTournamentProperty(TournamentExtraPropertyKey.AVOID_DUPLICATES, $event.checked + '');
  }

  protected readonly TournamentType = TournamentType;
  protected readonly BiitProgressBarType = BiitProgressBarType;
}
