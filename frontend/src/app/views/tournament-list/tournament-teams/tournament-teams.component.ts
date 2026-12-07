import {ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output,} from '@angular/core';
import {MessageService} from "../../../services/message.service";
import {Tournament} from "../../../models/tournament";
import {RoleType} from "../../../models/role-type";
import {RoleService} from "../../../services/role.service";
import {ParticipantService} from "../../../services/participant.service";
import {forkJoin, Observable, of, takeUntil} from "rxjs";
import {Participant} from "../../../models/participant";
import {UserListData} from "../../../components/basic/user-list/user-list-data";
import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray, CdkDropListGroup } from "@angular/cdk/drag-drop";
import {Team} from "../../../models/team";
import {TeamService} from "../../../services/team.service";
import {catchError, tap} from "rxjs/operators";
import {LoggerService} from "../../../services/logger.service";
import {NameUtilsService} from "../../../services/name-utils.service";
import {SystemOverloadService} from "../../../services/notifications/system-overload.service";
import {Club} from "../../../models/club";
import {RbacBasedComponent} from "../../../components/RbacBasedComponent";
import {RbacService} from "../../../services/rbac/rbac.service";
import {GroupService} from "../../../services/group.service";
import {Group} from "../../../models/group";
import {StatisticsChangedService} from "../../../services/notifications/statistics-changed.service";
import {FightService} from "../../../services/fight.service";
import {RankingService} from "../../../services/ranking.service";
import {random} from "../../../utils/random/random";
import {FilterResetService} from "../../../services/notifications/filter-reset.service";
import {Fight} from "../../../models/fight";
import {Role} from "../../../models/role";
import {ScoreOfCompetitor} from "../../../models/score-of-competitor";
import {TournamentType} from "../../../models/tournament-type";
import {getBalancedMember} from "../../../utils/teams/members";
import {CsvService} from "../../../services/csv-service";
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { BiitProgressBarType, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import { BiitActionButtonModule, BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { UserListComponent } from '../../../components/basic/user-list/user-list.component';
import { FightStatisticsPanelComponent } from '../../../components/fight-statistics-panel/fight-statistics-panel.component';
import { FormsModule } from '@angular/forms';
import { MatCard, MatCardHeader, MatCardTitle, MatCardContent } from '@angular/material/card';
import { BiitIconModule } from '@biit-solutions/wizardry-theme/icon';
import { RbacPipe } from '../../../pipes/rbac-pipe/rbac.pipe';
import { HasPermissionPipe } from '../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-teams',
    templateUrl: './tournament-teams.component.html',
    styleUrls: ['./tournament-teams.component.scss'],
    imports: [TranslocoDirective, BiitProgressBarModule, BiitActionButtonModule, BiitIconButtonModule, MatButton, MatIcon, CdkDropListGroup, CdkDropList, UserListComponent, FightStatisticsPanelComponent, FormsModule, MatCard, CdkDrag, MatCardHeader, MatCardTitle, BiitIconModule, MatCardContent, BiitButtonModule, TranslocoPipe, RbacPipe, HasPermissionPipe]
})
export class TournamentTeamsComponent extends RbacBasedComponent implements OnInit {

  @Input()
  tournament: Tournament;
  @Output() closed: EventEmitter<Tournament> = new EventEmitter<Tournament>();

  protected BiitProgressBarType = BiitProgressBarType;

  userListData: UserListData = new UserListData();
  teams: Team[];
  members: Map<Team, (Participant | undefined)[]> = new Map<Team, (Participant | undefined)[]>();
  groups: Group[] = [];
  groupsLoaded: boolean = false;
  teamSize: number[];
  protected addingTeam: boolean = false;
  loadingGlobal: boolean = false;

  constructor(private readonly messageService: MessageService,
              private readonly loggerService: LoggerService, private readonly teamService: TeamService, private readonly roleService: RoleService,
              public nameUtilsService: NameUtilsService, private readonly systemOverloadService: SystemOverloadService,
              rbacService: RbacService, private readonly groupService: GroupService, private readonly fightService: FightService,
              private readonly rankingService: RankingService, private readonly statisticsChangedService: StatisticsChangedService,
              private readonly filterResetService: FilterResetService, public csvService: CsvService,
               private readonly translateService: TranslocoService, private readonly cdr: ChangeDetectorRef,
               private readonly participantService: ParticipantService) {
    super(rbacService);
  }

  getMembersContainer(team: Team): (Participant | undefined)[] {
    return this.members.get(team)!;
  }

  private sortTeamsByName(teams: Team[]): Team[] {
    return teams.sort((a: Team, b: Team): number => a.name.localeCompare(b.name));
  }

  private buildTeamSize(): void {
    this.teamSize = [];
    for (let i = 0; i < this.tournament.teamSize; i++) {
      this.teamSize.push(i);
    }
  }

  private blockParticipantsIfTournamentLocked(): void {
    if (!this.tournament.locked) {
      return;
    }
    for (const participant of this.userListData.participants) {
      participant.locked = participant.locked || this.tournament.locked;
    }
  }

  private removeAssignedParticipantsFromAvailableList(teams: Team[]): void {
    const memberIds: Set<number> = new Set<number>();
    for (const team of teams) {
      for (const member of team.members) {
        if (member?.id !== undefined) {
          memberIds.add(member.id);
        }
      }
      this.members.set(team, team.members);
    }
    this.userListData.participants = this.userListData.participants.filter((participant: Participant): boolean => !memberIds.has(participant.id!));
  }

  private loadTeamsAndParticipants(): void {
    const teamsRequest: Observable<Team[]> = this.teamService.getFromTournament(this.tournament);
    const roleRequests: Observable<Role[]> = this.roleService.getFromTournamentAndType(this.tournament.id!, RoleType.COMPETITOR);
    const participantsRequest = this.participantService.getAll().pipe(catchError(() => of([] as Participant[])));
    forkJoin([teamsRequest, roleRequests, participantsRequest]).pipe(takeUntil(this.destroySubject))
      .subscribe(([teams, roles, participants]): void => {
      roles ??= [];
      const clubs = new Map(participants.map(participant => [participant.id, participant.club]));
      roles.forEach(role => role.participant.club ??= clubs.get(role.participant.id));
      teams?.forEach(team => team.members.forEach(member => {
        if (member) {
          member.club ??= clubs.get(member.id);
        }
      }));
      this.userListData = new UserListData();
      this.userListData.participants = roles.map((role: Role) => role.participant).sort((a: Participant, b: Participant): number => {
        return a.lastname.localeCompare(b.lastname) || a.name.localeCompare(b.name);
      });
      this.blockParticipantsIfTournamentLocked();
      if (teams === undefined) {
        return;
      }
      this.teams = this.sortTeamsByName(teams);
      this.removeAssignedParticipantsFromAvailableList(this.teams);
      this.userListData.filteredParticipants = this.userListData.participants;
      this.buildTeamSize();
      this.cdr.markForCheck();
    });
  }

  private loadGroups(): void {
    this.groupService.getFromTournament(this.tournament.id!).pipe(takeUntil(this.destroySubject)).subscribe((_groups: Group[]): void => {
      this.groups = _groups;
      this.groupsLoaded = true;
      this.cdr.markForCheck();
    });
  }

  private loadTeamLocks(): void {
    this.fightService.getFromTournament(this.tournament).pipe(takeUntil(this.destroySubject)).subscribe((_fights: Fight[]): void => {
      const teamIdsInFights: Set<number> = new Set<number>([
        ..._fights.map((fight: Fight) => fight.team1?.id),
        ..._fights.map((fight: Fight) => fight.team2?.id)
      ].filter((teamId): teamId is number => teamId !== undefined));
      if (this.teams) {
        for (const team of this.teams) {
          team.locked = teamIdsInFights.has(team.id!);
        }
      }
    });
  }

  ngOnInit(): void {
    this.loadTeamsAndParticipants();
    this.loadGroups();
    this.loadTeamLocks();
  }

  getMember(team: Team, index: number): Participant | undefined {
    return this.getMembersContainer(team)[index];
  }

  getCardTitle(team: Team, index: number): string {
    const member: Participant | undefined = this.getMember(team, index);
    if (member) {
      return member.lastname + ", " + member.name;
    }
    return "";
  }

  getCardSubTitle(team: Team, index: number): string {
    const member: Participant | undefined = this.getMember(team, index);
    if (member) {
      const club: Club | undefined = member.club;
      if (club) {
        return club.name;
      }
    }
    return "";
  }

  private transferCard(event: CdkDragDrop<(Participant | undefined)[], any>, memberIndex: number): Participant | undefined {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, memberIndex);
    } else {
      const translatedTeamMember = event.previousContainer.data[event.previousIndex];
      event.previousContainer.data.splice(event.previousIndex, 1);
      event.container.data[memberIndex] = translatedTeamMember;
    }
    return event.container.data[memberIndex];
  }

  private sortParticipantLists(): void {
    this.userListData.filteredParticipants.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));
    this.userListData.participants.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));
  }

  private removeParticipantFromList(participant: Participant): void {
    if (this.userListData.filteredParticipants.includes(participant)) {
      this.userListData.filteredParticipants.splice(this.userListData.filteredParticipants.indexOf(participant), 1);
    }
    if (this.userListData.participants.includes(participant)) {
      this.userListData.participants.splice(this.userListData.participants.indexOf(participant), 1);
    }
  }

  private ensureParticipantInList(participant: Participant): void {
    if (!this.userListData.participants.includes(participant)) {
      this.userListData.participants.push(participant);
    }
    if (!this.userListData.filteredParticipants.includes(participant)) {
      this.userListData.filteredParticipants.push(participant);
    }
  }

  private reorderMemberOnSameTeam(team: Team, participant: Participant, memberIndex: number, sourceIndex: number): void {
    if (team.members[memberIndex] === undefined) {
      team.members[memberIndex] = participant;
      team.members[sourceIndex] = undefined;
    } else {
      moveItemInArray(team.members, sourceIndex, memberIndex);
    }
  }

  private updateSingleMemberTeamName(team: Team, participant: Participant): void {
    if (this.tournament.teamSize === 1) {
      team.name = participant.lastname + ", " + participant.name;
    }
  }

  removeFromTeam(event: CdkDragDrop<Participant[], any>): void {
    // Correct index, as always return the first non-empty.
    const sourceTeam: Team | undefined = this.searchTeam(event as CdkDragDrop<(Participant | undefined)[], any>);
    const movedParticipant: Participant = event.item.data;

    //Remove from source data.
    if (sourceTeam && this.members) {
      const sourceIndex: number | undefined = this.members.get(sourceTeam)?.indexOf(movedParticipant);
      if (sourceIndex !== undefined) {
        //Removing team member from team.
        const teamMembers: (Participant | undefined)[] | undefined = this.members.get(sourceTeam);
        if (teamMembers) {
          teamMembers[sourceIndex] = undefined;
          this.members.set(sourceTeam, teamMembers);
        }

        this.deleteMemberFromTeam(movedParticipant);
        this.updateTeam(sourceTeam, undefined);
        this.ensureParticipantInList(movedParticipant);
        this.sortParticipantLists();
      }
    }
  }

  deleteMemberFromTeam(participant: Participant): void {
    this.teamService.deleteByMemberAndTournament(participant, this.tournament).pipe(
      tap(() => {
        this.loggerService.info("infoMemberDeleted");
      }),
      catchError(this.messageService.handleError<Team>("removing '" + participant.name + " " + participant.lastname + "'"))
    ).subscribe(() => {
      this.messageService.infoMessage("infoMemberDeleted");
    });
  }

  dropMember(event: CdkDragDrop<(Participant | undefined)[], any>, team: Team, memberIndex: number): void {
    const sourceTeam: Team | undefined = this.searchTeam(event);
    const participant = event.item.data;
    team.members = this.getMembersContainer(team);
    if (sourceTeam === team) {
      //Reordering the team.
      const sourceIndex: number | undefined = this.members.get(sourceTeam)?.indexOf(event.item.data);
      if (sourceIndex !== undefined) {
        this.reorderMemberOnSameTeam(team, participant, memberIndex, sourceIndex);
      }
      this.updateTeam(team, participant);
    } else {
      //Move from user list to team.
      this.transferCard(event, memberIndex);
      // Update origin team.
      if (sourceTeam) {
        //Delete member from team, as it is returning to the user list.
        this.updateTeam(sourceTeam, undefined);
      }
      //Updated destination team.
      this.updateTeam(team, participant);
    }
    //Reset filter
    this.filterResetService.resetFilter.next(true);
    this.updateSingleMemberTeamName(team, participant);
    this.removeParticipantFromList(participant);
  }

  updateTeam(team: Team, member: Participant | undefined): void {
    this.teamService.update(team).pipe(
      tap((newTeam: Team): void => {
        if (member) {
          this.loggerService.info("Team '" + newTeam.name + "' member '" + member.name + " " + member.lastname + "' updated.")
        } else {
          this.loggerService.info("Team '" + newTeam.name + "' updated.");
        }
      }),
      catchError(member ? this.messageService.handleError<Team>("Updating '" + member.name + " " + member.lastname + "'") :
        this.messageService.handleError<Team>("Updating '" + team.name + "'"))
    ).subscribe(() => {
      if (member) {
        this.messageService.infoMessage("infoTeamUpdated");
      }
      this.statisticsChangedService.areStatisticsChanged.next(true);
    })
    ;
  }

  searchTeam(event: CdkDragDrop<(Participant | undefined)[], any>): Team | undefined {
    const participant: Participant = event.previousContainer.data[event.previousIndex];
    for (let team of this.members.keys()) {
      if (this.getMembersContainer(team).includes(participant)) {
        return team;
      }
    }
    return undefined;
  }

  dropListEnterPredicate(memberIndex: number, team: Team) {
    return function (_item: CdkDrag<Participant>, _dropList: CdkDropList): boolean {
      if (team) {
        return !team.locked && team.members[memberIndex] === undefined;
      }
      return true;
    };
  }

  isTeamLocked(team: Team): boolean {
    return team.locked;
  }

  setEditable(team: Team, editable: boolean): void {
    if (this.tournament.teamSize > 1) {
      team.editing = editable;
    }
  }

  updateTeamName(team: Team): void {
    this.teamService.update(team).pipe(
      tap((newTeam: Team) => {
        this.loggerService.info("Team name updated to '" + newTeam.name + "'.")
      }),
      catchError(this.messageService.handleError<Team>("Updating team name to '" + team.name + "'."))
    ).subscribe((): void => {
      this.messageService.infoMessage("infoTeamUpdated");
    });
  }

  addTeam(): void {
    const team: Team = new Team();
    team.tournament = this.tournament;

    this.addingTeam = true;
    this.teamService.add(team).pipe(
      tap((): void => {
        this.loggerService.info("Adding new team.");
      }),
      catchError(this.messageService.handleError<Team>("Adding new team."))
    ).subscribe((_team: Team): void => {
      const teams: Team[] = [];
      teams.push(_team);
      if (TournamentType.usesDefaultGroup(this.tournament.type)) {
        this.groupService.addTeamsToGroup(this.groups[0]!.id!, teams).pipe(
          tap((): void => {
            this.loggerService.info("Adding team to group.");
          }),
          catchError(this.messageService.handleError<Group>("Adding team to group."))
        ).subscribe();
      }
      this.messageService.infoMessage("infoTeamStored");
      this.teams.push(_team);
      this.members.set(_team, []);
      this.statisticsChangedService.areStatisticsChanged.next(true);
    }).add(() => this.addingTeam = false);
  }

  deleteTeam(team: Team): void {
    for (let participant of team.members) {
      if (participant) {
        if (!this.userListData.participants.includes(participant)) {
          this.userListData.participants.push(participant);
        }
        if (!this.userListData.filteredParticipants.includes(participant)) {
          this.userListData.filteredParticipants.push(participant);
        }
      }
    }
    this.userListData.filteredParticipants.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));
    this.userListData.participants.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));

    const teams: Team[] = [];
    teams.push(team);
    this.groupService.deleteTeamsFromGroup(this.groups[0]!.id!, teams).pipe(
      tap((): void => {
        this.loggerService.info("Team '" + team.name + "' removed from group.");
      }),
      catchError(this.messageService.handleError<Team>("removing team '" + team.name + "' from group."))
    ).subscribe(() => {
      this.teamService.delete(team).pipe(
        tap(() => {
          this.loggerService.info("Team '" + team.name + "' removed.");
        }),
        catchError(this.messageService.handleError<Team>("removing team '" + team.name + "' from database."))
      ).subscribe(() => {
        this.messageService.infoMessage("infoTeamDeleted");
        this.teams.splice(this.teams.indexOf(team), 1);
        this.statisticsChangedService.areStatisticsChanged.next(true);
      });
    });
    this.members.delete(team);
  }

  balancedTeams(): void {
    let participants: Participant[];
    participants = [...[...this.members.values()].flat().filter((participant): participant is Participant => !!participant), ...this.userListData.participants];

    this.loadingGlobal = true;
    this.rankingService.getCompetitorsGlobalScoreRanking(participants, undefined).subscribe((_scoreRanking: ScoreOfCompetitor[]): void => {
      const sortedParticipants: Participant[] = _scoreRanking.map((scoreOfCompetitor: ScoreOfCompetitor) => scoreOfCompetitor.competitor);
      for (let team of this.teams) {
        team.members = [];
        for (let i = 0; i < (this.tournament.teamSize ? this.tournament.teamSize : 1); i++) {
          const participant: Participant = getBalancedMember(sortedParticipants, team.members.length,
            (this.tournament.teamSize ? this.tournament.teamSize : 1));
          if (participant) {
            team.members[i] = participant;
            sortedParticipants.splice(sortedParticipants.indexOf(participant), 1);
          }
        }
        this.members.set(team, team.members);
        this.teamService.update(team).pipe(
          tap((newTeam: Team): void => {
            this.loggerService.info("Team '" + newTeam.name + "' updated.");
          }),
          catchError(this.messageService.handleError<Team>("Updating '" + team.name + "'"))
        ).subscribe(() => this.statisticsChangedService.areStatisticsChanged.next(true))
          .add(() => this.loadingGlobal = false);
      }
      //Remaining one on left column.
      this.userListData.participants = sortedParticipants;
      this.userListData.filteredParticipants = this.userListData.participants;
      this.cdr.markForCheck();
    });
  }

  randomTeams(): void {
    let participants: Participant[];
    participants = [...[...this.members.values()].flat().filter((participant): participant is Participant => !!participant), ...this.userListData.participants];
    for (let team of this.teams) {
      team.members = [];
      for (let i = 0; i < (this.tournament.teamSize ? this.tournament.teamSize : 1); i++) {
        const participant: Participant = this.getRandomMember(participants);
        if (participant) {
          team.members[i] = participant;
        }
      }
      this.members.set(team, team.members);
      this.teamService.update(team).pipe(
        tap((newTeam: Team) => {
          this.loggerService.info("Team '" + newTeam.name + "' updated.");
        }),
        catchError(this.messageService.handleError<Team>("Updating '" + team.name + "'"))
      ).subscribe(() => this.statisticsChangedService.areStatisticsChanged.next(true));
    }
    //Remaining one on left column.
    this.userListData.participants = participants;
    this.userListData.filteredParticipants = this.userListData.participants;
  }

  getRandomMember(participants: Participant[]): Participant {
    const selected: number = Math.floor(random() * participants.length);
    const participant: Participant = participants[selected];
    participants.splice(selected, 1);
    return participant;
  }

  generateTeams(): void {
    if (this.tournament.teamSize === 1) {
      this.assignTeamByParticipant();
    } else {
      this.balancedTeams();
    }
  }

  assignTeamByParticipant(): void {
    this.teams = [];
    let participants: Participant[];
    participants = [...[...this.members.values()].flat().filter((participant): participant is Participant => !!participant), ...this.userListData.participants];
    this.loadingGlobal = true;
    this.members = new Map<Team, Participant[]>();
    const usedNames = new Set<string>();
    for (const member of participants) {
      const team: Team = new Team();
      team.tournament = this.tournament;
      team.name = this.nameUtilsService.getLastnameNameNoSpaces(member);
      const baseName = team.name;
      let suffix = 2;
      while (usedNames.has(team.name.toLocaleLowerCase())) {
        team.name = `${baseName} (${suffix++})`;
      }
      usedNames.add(team.name.toLocaleLowerCase());
      team.members = [];
      team.members[0] = member;
      this.teams.push(team);
    }
    this.teamService.setAll(this.teams).subscribe((_teams: Team[]): void => {
      this.messageService.infoMessage("infoTeamsAdded");
      this.teams = _teams
      this.userListData.participants = [];
      this.userListData.filteredParticipants = this.userListData.participants;
      for (const team of _teams) {
        this.members.set(team, team.members);
      }
      this.systemOverloadService.isBusy.next(false);
      this.statisticsChangedService.areStatisticsChanged.next(true);
      this.cdr.markForCheck();
    }).add(() => this.loadingGlobal = false);
  }

  downloadPDF(): void {
    if (this.tournament?.id) {
      this.loadingGlobal = true;
      this.teamService.getTeamsByTournament(this.tournament.id).subscribe((pdf: Blob): void => {
        const blob: Blob = new Blob([pdf], {type: 'application/pdf'});
        const downloadURL: string = window.URL.createObjectURL(blob);

        const anchor: HTMLAnchorElement = document.createElement("a");
        anchor.download = "Team List - " + this.tournament.name + ".pdf";
        anchor.href = downloadURL;
        anchor.click();
      }).add(() => {
        this.loadingGlobal = false;
      });
    }
  }

  handleFileInput(event: Event) {
    const element = event.currentTarget as HTMLInputElement;
    let fileList: FileList | null = element.files;
    if (fileList) {
      const file: File | null = fileList.item(0);
      if (file) {
        this.csvService.addTeams(file, this.tournament.id).pipe(takeUntil(this.destroySubject)).subscribe(_teams => {
          if (_teams.length === 0) {
            this.messageService.infoMessage('teamStored');
            //We cancel action or will be saved later again.
            this.closed.emit();
          } else {
            const parameters: object = {element: _teams[0].name};
            this.messageService.errorMessage(this.translateService.translate('failedOnCsvField', parameters));
          }
        });
      }
    }
  }
}
