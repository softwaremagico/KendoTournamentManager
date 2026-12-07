import {ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {ParticipantService} from "../../../services/participant.service";
import {Tournament} from "../../../models/tournament";
import {UserListData} from "../../../components/basic/user-list/user-list-data";
import { CdkDragDrop, transferArrayItem, CdkDropListGroup, CdkDropList } from "@angular/cdk/drag-drop";
import {Participant} from "../../../models/participant";
import {RoleType} from "../../../models/role-type";
import {RoleService} from "../../../services/role.service";
import {MessageService} from "../../../services/message.service";
import {Role} from "../../../models/role";
import {finalize, forkJoin} from "rxjs";
import {RbacService} from "../../../services/rbac/rbac.service";
import {RbacBasedComponent} from "../../../components/RbacBasedComponent";
import {FilterResetService} from "../../../services/notifications/filter-reset.service";
import {StatisticsChangedService} from "../../../services/notifications/statistics-changed.service";
import {TeamService} from "../../../services/team.service";
import {Team} from "../../../models/team";
import { BiitProgressBarType, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { UserListComponent } from '../../../components/basic/user-list/user-list.component';
import { FightStatisticsPanelComponent } from '../../../components/fight-statistics-panel/fight-statistics-panel.component';
import { UserCardComponent } from '../../../components/user-card/user-card.component';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { HasPermissionPipe } from '../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-roles',
    templateUrl: './tournament-roles.component.html',
    styleUrls: ['./tournament-roles.component.scss'],
    imports: [TranslocoDirective, BiitProgressBarModule, CdkDropListGroup, CdkDropList, UserListComponent, FightStatisticsPanelComponent, UserCardComponent, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class TournamentRolesComponent extends RbacBasedComponent implements OnInit {

  @Input()
  tournament: Tournament;
  @Output() closed: EventEmitter<Tournament> = new EventEmitter<Tournament>();

  protected BiitProgressBarType = BiitProgressBarType;

  userListData: UserListData = new UserListData();
  roleTypes: RoleType[] = RoleType.toArray();
  participants: Map<RoleType, Participant[]> = new Map<RoleType, Participant[]>();
  showAvatars: boolean = false;
  loadingGlobal: boolean = false;
  private readonly pendingCompetitors: Set<Participant> = new Set<Participant>();

  constructor(public readonly participantService: ParticipantService, public readonly roleService: RoleService,
              private readonly messageService: MessageService,
              rbacService: RbacService, private readonly filterResetService: FilterResetService,
               private readonly statisticsChangedService: StatisticsChangedService,
               private readonly teamService: TeamService, private readonly cdr: ChangeDetectorRef) {
    super(rbacService);
  }

  getParticipantsContainer(role: RoleType): Participant[] {
    if (this.participants.get(role) === undefined) {
      this.participants.set(role, []);
    }
    return this.participants.get(role)!;
  }

  ngOnInit(): void {
    let participantsRequest = this.participantService.getAll();
    let roleRequests = this.roleService.getFromTournamentAndTypes(this.tournament.id!, RoleType.toArray());

    forkJoin([participantsRequest, roleRequests]).subscribe(([participants, roles]): void => {
      //Get roles
      for (let roleType of this.roleTypes) {
        const rolesFromType: Role[] = roles.filter(role => role.roleType === roleType);
        this.participants.set(roleType, rolesFromType.map(role => role.participant).sort(function (a: Participant, b: Participant) {
          return a.lastname.localeCompare(b.lastname) || a.name.localeCompare(b.name);
        }));
        //Update participant's club from roles. Needed if dropping back the card from role to user list.
        this.participants.get(roleType)!.forEach((participant: Participant) => {
          participant.club = participants.find(p => p.id === participant.id)?.club;
        })
        //Get participants and subtract the ones already with roles.
        const participantsIds: Set<number | undefined> = new Set(this.participants.get(roleType)!.map(participant => participant.id));
        participants = participants.filter((participantWithoutRole: Participant) => !participantsIds
          .has(participantWithoutRole.id));
      }
      participants.sort(function (a: Participant, b: Participant) {
        return a.lastname.localeCompare(b.lastname) || a.name.localeCompare(b.name);
      });
      //Block participants and avatars.
      for (let participant of participants) {
        if (this.tournament.locked) {
          participant.locked = participant.locked || this.tournament.locked;
        }
        if (participant?.hasAvatar) {
          this.showAvatars = true;
        }
      }
      this.userListData = new UserListData();
       this.userListData.participants = participants;
       this.userListData.filteredParticipants = [...participants];
       this.cdr.detectChanges();
      //Prevent removing participants that are on teams already
      this.teamService.getFromTournament(this.tournament).subscribe((_teams: Team[]): void => {
        let teamMembers: Participant[] = [];
        for (let team of _teams) {
          for (let member of team.members) {
            if (member) {
              teamMembers.push(member);
            }
          }
        }
        for (let participant of this.participants.get(RoleType.COMPETITOR)!) {
          participant.locked = teamMembers.some(p => p.id === participant.id) || this.tournament.locked;
        }
      });
    });
  }

  transferCard(event: CdkDragDrop<Participant[], any>): Participant | undefined {
    if (event.previousContainer !== event.container) {
      transferArrayItem(
        event.previousContainer.data,
        event.container.data,
        event.previousIndex,
        event.currentIndex,
      );
      return event.container.data[event.currentIndex];
    }
    return undefined;
  }

  removeRole(event: CdkDragDrop<Participant[], any>): void {
    // The source drop list is identified by its role type. Removing one role must
    // not delete the other roles of a multi-role participant.
    const roleType: RoleType | undefined = this.roleTypes.find(type => type === event.previousContainer.id)
      ?? [...this.participants.entries()].find(([, members]) => members === event.previousContainer.data)?.[0];
    if (roleType === undefined) {
      return;
    }
    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
    const participant: Participant = event.container.data[event.currentIndex]
    this.roleService.deleteByParticipantAndTournamentAndRole(participant, this.tournament, roleType).subscribe((): void => {
      this.messageService.infoMessage("infoRoleDeleted");
      this.statisticsChangedService.areStatisticsChanged.next(true);
    });
    if (!this.userListData.filteredParticipants.includes(participant)) {
      this.userListData.filteredParticipants.push(participant);
    }
    if (!this.userListData.participants.includes(participant)) {
      this.userListData.participants.push(participant);
    }
    this.userListData.filteredParticipants.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));
    this.userListData.participants.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));
  }

  dropParticipant(event: CdkDragDrop<Participant[], any>, roleName: RoleType): void {
    const availableParticipants = [...this.userListData.participants];
    const filteredParticipants = [...this.userListData.filteredParticipants];
    const participant: Participant | undefined = this.transferCard(event);
    if (!participant) {
      return;
    }
    const role: Role = new Role();
    role.tournament = this.tournament;
    role.participant = participant;
    role.roleType = roleName;
    this.userListData.participants = this.userListData.participants.filter(user => user !== participant);
    this.userListData.filteredParticipants = this.userListData.filteredParticipants.filter(user => user !== participant);
    this.shortRoles();
    const rollback = (): void => {
      const index = event.container.data.indexOf(participant);
      if (index >= 0) {
        event.container.data.splice(index, 1);
      }
      event.previousContainer.data.splice(event.previousIndex, 0, participant);
      this.userListData.participants = availableParticipants;
      this.userListData.filteredParticipants = filteredParticipants;
      this.cdr.detectChanges();
    };
    this.roleService.add(role).subscribe({
      next: (_role: Role): void => {
        if (!_role) {
          rollback();
          return;
        }
        this.messageService.infoMessage("infoRoleStored");
        this.filterResetService.resetFilter.next(true);
        this.statisticsChangedService.areStatisticsChanged.next(true);
        this.cdr.detectChanges();
      },
      error: rollback
    });
  }

  addCompetitor(participant: Participant): void {
    if (participant.locked || this.tournament.locked || !this.rbacService.isAllowed(this.RbacActivity.EDIT_ROLE)
      || this.pendingCompetitors.has(participant) || !this.userListData.participants.includes(participant)) {
      return;
    }
    const role: Role = new Role();
    role.tournament = this.tournament;
    role.participant = participant;
    role.roleType = RoleType.COMPETITOR;
    this.pendingCompetitors.add(participant);
    this.roleService.add(role).pipe(finalize(() => this.pendingCompetitors.delete(participant))).subscribe({
      next: savedRole => {
        if (!savedRole) {
          return;
        }
        this.getParticipantsContainer(RoleType.COMPETITOR).push(participant);
        this.userListData.participants = this.userListData.participants.filter(user => user !== participant);
        this.userListData.filteredParticipants = this.userListData.filteredParticipants.filter(user => user !== participant);
        this.shortRoles();
        this.messageService.infoMessage("infoRoleStored");
        this.filterResetService.resetFilter.next(true);
        this.statisticsChangedService.areStatisticsChanged.next(true);
        this.cdr.detectChanges();
      },
      error: () => {
        // The HTTP error interceptor reports the failure; keep the participant available for retry.
        this.cdr.detectChanges();
      }
    });
  }

  private shortRoles(): void {
    this.participants.forEach(function (value: Participant[], key: RoleType): void {
      value.sort((a: Participant, b: Participant) => a.lastname.localeCompare(b.lastname));
    });
  }

  downloadPDF(): void {
    if (this.tournament?.id) {
      this.loadingGlobal = true;
      this.roleService.getRolesByTournament(this.tournament.id).subscribe((pdf: Blob): void => {
        const blob: Blob = new Blob([pdf], {type: 'application/pdf'});
        const downloadURL: string = window.URL.createObjectURL(blob);

        const anchor: HTMLAnchorElement = document.createElement("a");
        anchor.download = "Role List - " + this.tournament.name + ".pdf";
        anchor.href = downloadURL;
        anchor.click();
      }).add(() => {
        this.loadingGlobal = false;
      });
    }
  }

  countRole(roleType: RoleType): number {
    if (!this.participants!.get(roleType)) {
      return 0;
    }
    return this.participants.get(roleType)!.length;
  }

}
