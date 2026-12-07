import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {FightCreator} from "../fight-creator/fight-creator.component";
import {Team} from "../../models/team";
import {TeamService} from "../../services/team.service";
import {FightService} from "../../services/fight.service";
import {GroupService} from "../../services/group.service";
import {MessageService} from "../../services/message.service";
import {GroupUpdatedService} from "../../services/notifications/group-updated.service";
import {TournamentExtendedPropertiesService} from "../../services/tournament-extended-properties.service";
import {forkJoin, Observable} from "rxjs";
import {TournamentExtendedProperty} from "../../models/tournament-extended-property.model";
import {TournamentExtraPropertyKey} from "../../models/tournament-extra-property-key";
import { CdkDragDrop, transferArrayItem, CdkDropListGroup, CdkDropList } from "@angular/cdk/drag-drop";
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { NgClass } from '@angular/common';
import { TeamListComponent } from '../basic/team-list/team-list.component';
import { TeamCardComponent } from '../team-card/team-card.component';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'senbatsu-fight-creator',
    templateUrl: '../fight-creator/fight-creator.component.html',
    styleUrls: ['./senbatsu-fight-creator.component.scss'],
    imports: [TranslocoDirective, CdkDropListGroup, NgClass, CdkDropList, TeamListComponent, TeamCardComponent, BiitButtonModule, TranslocoPipe]
})
export class SenbatsuFightCreatorComponent extends FightCreator implements OnInit {

  override horizontalClass: string = 'list-horizontal';
  private originalTeams: Team[];

  constructor(
    protected override readonly teamService: TeamService,
    protected override readonly fightService: FightService,
    protected override readonly groupServices: GroupService,
    protected override readonly messageService: MessageService,
    protected override readonly groupUpdatedService: GroupUpdatedService,
    private readonly tournamentExtendedPropertiesService: TournamentExtendedPropertiesService
  ) {
    super(teamService, fightService, groupServices, messageService, groupUpdatedService);
  }


  override getTeams(): void {
    const teamRequest: Observable<Team[]> = this.teamService.getRemainingFromTournament(this.tournament);
    const challengeRangeRequest: Observable<TournamentExtendedProperty> = this.tournamentExtendedPropertiesService.getByTournamentAndKey(this.tournament, TournamentExtraPropertyKey.SENBATSU_CHALLENGE_DISTANCE);

    forkJoin([teamRequest, challengeRangeRequest]).subscribe(([_teams, _challengeProperty]): void => {
      //Set the teams.
      this.originalTeams = [..._teams];
      const challengerTeam: Team | undefined = _teams.shift();
      if (challengerTeam !== undefined) {
        this.selectedTeam1.push(challengerTeam);
      }
      this.teamListData.teams = _teams;
      this.teamListData.filteredTeams = _teams;

      //Disable teams that are not reachable.
      const challengeDistance: number = Number(_challengeProperty.propertyValue);
      this.teamDragDisabled = _teams.slice(challengeDistance);
    });

  }

  override dropTeam(event: CdkDragDrop<Team[], any>): Team {
    if (event.container.data.length === 0 || (event.container.data !== this.selectedTeam1 || event.container.data !== this.selectedTeam2)) {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex,
      );
    }
    const sortedFilteredTeams: Team[] = [...this.teamListData.filteredTeams].sort((a: Team, b: Team) => this.originalTeams.indexOf(a) - this.originalTeams.indexOf(b));
    const sortedTeams: Team[] = [...this.teamListData.teams].sort((a: Team, b: Team) => this.originalTeams.indexOf(a) - this.originalTeams.indexOf(b));
    this.teamListData.filteredTeams = sortedFilteredTeams;
    this.teamListData.teams = sortedTeams;
    return event.container.data[event.currentIndex];
  }
}

