import {ChangeDetectionStrategy, Component, HostListener, OnDestroy, OnInit} from '@angular/core';
import {MessageService} from "../../services/message.service";
import {FightService} from "../../services/fight.service";
import {Fight} from "../../models/fight";
import {Tournament} from "../../models/tournament";
import {ActivatedRoute, Router} from "@angular/router";
import {TournamentService} from "../../services/tournament.service";
import {TournamentType} from "../../models/tournament-type";
import {GroupService} from "../../services/group.service";
import {Team} from "../../models/team";
import {Duel} from "../../models/duel";
import {DuelService} from "../../services/duel.service";
import {TimeChangedService} from "../../services/notifications/time-changed.service";
import {DuelChangedService} from "../../services/notifications/duel-changed.service";
import {UntieAddedService} from "../../services/notifications/untie-added.service";
import {Group} from "../../models/group";
import {DuelType} from "../../models/duel-type";
import {UserSessionService} from "../../services/user-session.service";
import {MembersOrderChangedService} from "../../services/notifications/members-order-changed.service";
import {Subject, Subscription, takeUntil} from "rxjs";
import {Score} from "../../models/score";
import {RbacBasedComponent} from "../../components/RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import {GroupUpdatedService} from "../../services/notifications/group-updated.service";
import {SystemOverloadService} from "../../services/notifications/system-overload.service";
import {RxStompService} from "../../websockets/rx-stomp.service";
import {Message} from "@stomp/stompjs";
import {EnvironmentService} from "../../environment.service";
import {MessageContent} from "../../websockets/message-content.model";
import {LoginService} from "../../services/login.service";
import {AudioService} from "../../services/audio.service";
import {ProjectModeChangedService} from "../../services/notifications/project-mode-changed.service";
import {TournamentImageType} from "../../models/tournament-image-type";
import {FileService} from "../../services/file.service";
import {Participant} from "../../models/participant";
import { MatSpinnerOverlayComponent } from '../../components/mat-spinner-overlay/mat-spinner-overlay.component';
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/list';
import { FilterComponent } from '../../components/basic/filter/filter.component';
import { NgClass } from '@angular/common';
import { FightComponent } from '../../components/fight/fight.component';
import { UntieFightComponent } from '../../components/untie-fight/untie-fight.component';
import { TimerComponent } from '../../components/timer/timer.component';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { CompetitorsRankingComponent } from '../../components/competitors-ranking/competitors-ranking.component';
import { TeamRankingComponent } from '../../components/team-ranking/team-ranking.component';
import { FightCreator } from '../../components/fight-creator/fight-creator.component';
import { SenbatsuFightCreatorComponent } from '../../components/senbatsu-fight-creator/senbatsu-fight-creator.component';
import { LeagueGeneratorComponent } from './league-generator/league-generator.component';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'fight-list',
    templateUrl: './fight-list.component.html',
    styleUrls: ['./fight-list.component.scss'],
    imports: [MatSpinnerOverlayComponent, TranslocoDirective, BiitIconButtonModule, MatIcon, MatDivider, FilterComponent, NgClass, FightComponent, UntieFightComponent, TimerComponent, BiitPopupModule, CompetitorsRankingComponent, TeamRankingComponent, BiitButtonModule, FightCreator, SenbatsuFightCreatorComponent, LeagueGeneratorComponent, TranslocoPipe, HasPermissionPipe]
})
export class FightListComponent extends RbacBasedComponent implements OnInit, OnDestroy {

  private readonly websocketsPrefix: string = this.environmentService.getWebsocketPrefix();

  filteredFights: Map<number, Fight[]>;
  filteredUnties: Map<number, Duel[]>;
  //Check if a level label must be shown or not.
  filteredLevels: number[];

  selectedFight: Fight | undefined;
  selectedDuel: Duel | undefined;
  selectedGroup: Group | undefined | null;
  finishedGroup: Group | undefined | null;

  tournament: Tournament;
  timer: boolean = false;
  private readonly tournamentId: number | undefined;
  private readonly guestTicket: string | undefined;
  groups: Group[];
  swappedColors: boolean = false;
  swappedTeams: boolean = false;
  membersOrder: boolean = false;
  isWizardEnabled: boolean;
  isBracketsEnabled: boolean;
  kingOfTheMountainType: TournamentType = TournamentType.KING_OF_THE_MOUNTAIN;
  bubbleSortType: TournamentType = TournamentType.BUBBLE_SORT;
  showAvatars: boolean = false;

  resetFilterValue: Subject<boolean> = new Subject();

  resetTimerPosition: Subject<boolean> = new Subject();

  showLevelTags: boolean = false;
  showLevelOfGroup: Map<Group, boolean> = new Map<Group, boolean>;

  selectedShiaijo: number = -1;

  projectorMode: boolean = false;
  hideFinishedFights: boolean = false;

  protected showCompetitorsRanking: boolean = false;
  protected showTeamsRanking: boolean = false;
  protected showDrawWarningOnTeamsRankingOpen: boolean = false;
  protected confirmResetFights: boolean = false;
  protected confirmDeleteFights: boolean = false;

  private topicSubscription: Subscription;
  protected openNewFightPopup: boolean = false;
  protected openSenbatsuFightPopup: boolean = false
  protected openLeagueGeneratorPopup: boolean = false;
  protected newFight: Fight;

  filterInUse: boolean = false;
  protected bannerImage: string | null;

  constructor(private readonly router: Router, private readonly activatedRoute: ActivatedRoute,
              private readonly tournamentService: TournamentService, private readonly fightService: FightService,
              private readonly environmentService: EnvironmentService,
              private readonly groupService: GroupService, private readonly duelService: DuelService,
              private readonly timeChangedService: TimeChangedService, private readonly duelChangedService: DuelChangedService,
              private readonly untieAddedService: UntieAddedService, private readonly groupUpdatedService: GroupUpdatedService,
              private readonly userSessionService: UserSessionService,
              private readonly membersOrderChangedService: MembersOrderChangedService, private readonly messageService: MessageService,
              rbacService: RbacService, private readonly fileService: FileService,
              private readonly systemOverloadService: SystemOverloadService,
              private readonly rxStompService: RxStompService, private readonly loginService: LoginService,
              private readonly audioService: AudioService, private readonly projectModeChangedService: ProjectModeChangedService) {
    super(rbacService);
    this.filteredFights = new Map<number, Fight[]>();
    this.filteredUnties = new Map<number, Duel[]>();
    this.filteredLevels = [];
    this.groups = [];
    this.guestTicket = this.activatedRoute.snapshot.queryParamMap.get('ticket') ?? undefined;
    const state = this.router.lastSuccessfulNavigation?.()?.extras.state;
    if (state) {
      //Send by previous view.
      if (state['tournamentId'] && !Number.isNaN(Number(state['tournamentId']))) {
        this.tournamentId = Number(state['tournamentId']);
      } else {
        this.goBackToTournament();
      }
    } else {
      //Gets tournament from URL parameter (from QR codes).
      this.tournamentId = Number(this.activatedRoute.snapshot.queryParamMap.get('tournamentId'));
      if (!this.tournamentId) {
        this.tournamentId = Number(localStorage.getItem('tournamentId'));
      }
      if (!this.tournamentId || Number.isNaN(Number(this.tournamentId))) {
        this.goBackToTournament();
      }
    }
  }

  private isFromOtherSession(messageContent: MessageContent): boolean {
    return !messageContent.session || messageContent.session !== localStorage.getItem('session');
  }

  private isFussenGachiIn(scores: Score[] | undefined): boolean {
    return scores?.includes(Score.FUSEN_GACHI) ?? false;
  }

  private handleGroupUpdated(group: Group): void {
    this.clearSelectedFightState();
    this.replaceGroup(group);
    this.selectFirstGroupDuel(group);
  }

  private clearSelectedFightState(): void {
    this.selectedFight = undefined;
    this.selectedDuel = undefined;
  }

  private selectFirstGroupDuel(group: Group | undefined): void {
    const firstFight: Fight | undefined = group?.fights?.[0];
    const firstDuel: Duel | undefined = firstFight?.duels?.[0];
    if (!group || !firstFight || !firstDuel) {
      return;
    }
    this.selectedGroup = group;
    this.selectedFight = firstFight;
    this.selectDuel(firstDuel);
  }

  private applyReorderedCompetitors(duel: Duel, fight: Fight, fightReordered: Fight, reorderedDuel: Duel): boolean {
    let updated: boolean = false;
    if (fight.team1.id === fightReordered.team1.id) {
      duel.competitor1 = reorderedDuel.competitor1;
      updated = true;
    }
    if (fight.team2.id === fightReordered.team1.id) {
      duel.competitor2 = reorderedDuel.competitor1;
      updated = true;
    }
    if (fight.team1.id === fightReordered.team2.id) {
      duel.competitor1 = reorderedDuel.competitor2;
      updated = true;
    }
    if (fight.team2.id === fightReordered.team2.id) {
      duel.competitor2 = reorderedDuel.competitor2;
      updated = true;
    }
    return updated;
  }

  private subscribeUntieAdded(): void { // NOSONAR
    this.untieAddedService.isDuelsAdded.pipe(takeUntil(this.destroySubject)).subscribe((): void => { // NOSONAR
      this.refreshFights();
    });
  }

  private subscribeGroupUpdated(): void { // NOSONAR
    this.groupUpdatedService.isGroupUpdated.pipe(takeUntil(this.destroySubject)).subscribe((_group: Group): void => {
      this.handleGroupUpdated(_group);
    });
  }

  private subscribeMembersOrderChanged(): void {
    this.membersOrderChangedService.membersOrderChanged.pipe(takeUntil(this.destroySubject)).subscribe((_fight: Fight): void => {
      this.handleMembersOrderChanged(_fight);
    }); // NOSONAR
  }

  private handleFightMessage(messageContent: MessageContent): void {
    if (messageContent.topic !== "Fight" || !this.isFromOtherSession(messageContent)) {
      return;
    }
    const fight: Fight = JSON.parse(messageContent.payload);
    const messageType: string = (messageContent.type ?? 'updated').toLowerCase();
    if (messageType === "created") {
      this.refreshFights();
      return;
    }
    this.replaceFight(fight);
    if (this.projectorMode) {
      this.resetFilter();
    }
  }

  private handleUntieMessage(messageContent: MessageContent): void {
    if (messageContent.topic === "Duel" && this.isFromOtherSession(messageContent)) {
      this.refreshFights();
    }
  }

  private updateFollowingFights(fightReordered: Fight): boolean {
    let onlyNewFights: boolean = false;
    let updatedFights: boolean = false;
    for (const group of this.groups) {
      for (const fight of group.fights) {
        if (fight === fightReordered) {
          onlyNewFights = true;
        }
        if (onlyNewFights) {
          updatedFights = this.updateTeamOrder(fight, fightReordered);
        }
      }
    }
    return updatedFights;
  }

  private handleMembersOrderChanged(fightReordered: Fight | undefined): void {
    if (!fightReordered || !this.groups || !this.tournament) {
      this.systemOverloadService.isTransactionalBusy.next(false);
      return;
    }
    this.resetFilter();
    if (this.updateFollowingFights(fightReordered)) {
      this.fightService.updateAll(this.getFights()).pipe(takeUntil(this.destroySubject)).subscribe();
    }
    this.systemOverloadService.isTransactionalBusy.next(false);
  }

  private subscribeFightsTopics(): void {
    const tenantTopic = this.websocketsPrefix + '/tenant/' + this.loginService.getTenantId();
    this.topicSubscription = this.rxStompService.watch(tenantTopic + '/fights').subscribe((message: Message): void => {
      const messageContent: MessageContent = JSON.parse(message.body);
      this.handleFightMessage(messageContent);
    });

    this.topicSubscription.add(this.rxStompService.watch(tenantTopic + '/unties').subscribe((message: Message): void => {
      const messageContent: MessageContent = JSON.parse(message.body);
      this.handleUntieMessage(messageContent);
    }));
  }

  private loadTournamentAndFights(): void {
    if (!this.tournamentId) {
      return;
    }
    this.tournamentService.get(this.tournamentId).subscribe((tournament: Tournament): void => {
      this.tournament = tournament;
      if (localStorage.getItem('username') === "guest" && this.tournament.locked) {
        this.goBackToTournament();
      } else {
        this.refreshFights();
      }
      this.loadTournamentBanner();
    });
  }

  ngOnInit(): void {
    //If no user, try to log in with guest.
    if (this.loginService.isLoggedIn()) {
      this.initializeData();
    } else if (this.tournamentId) {
      this.loginService.setGuestUserSession(this.tournamentId, this.guestTicket, (): void => {
        this.initializeData();
      });
    } else {
      this.goBackToTournament();
    }
  }

  override ngOnDestroy(): void { // NOSONAR
    super.ngOnDestroy();
    this.changeProjectMode(false);
    this.topicSubscription?.unsubscribe();
  }

  initializeData(): void { // NOSONAR
    this.swappedColors = this.userSessionService.getSwappedColors();
    this.swappedTeams = this.userSessionService.getSwappedTeams();
    this.systemOverloadService.isTransactionalBusy.next(true);
    this.loadTournamentAndFights();
    this.subscribeUntieAdded();
    this.subscribeGroupUpdated();
    this.subscribeMembersOrderChanged();
    this.subscribeFightsTopics();
    this.rxStompService.reconnected$.pipe(takeUntil(this.destroySubject)).subscribe((): void => {
      // Events emitted while the socket was down are not replayed, so reload the
      // current tournament state instead of waiting for the next live event.
      this.refreshFights();
    });
  }

  updateTeamOrder(fight: Fight, fightReordered: Fight): boolean {
    let updatedFights: boolean = false;
    for (const [index, duel] of fight.duels.entries()) {
      if (index >= this.tournament.teamSize || !duel || duel.duration) {
        continue;
      }
      const reorderedDuel: Duel | undefined = fightReordered.duels[index];
      if (!reorderedDuel) {
        continue;
      }
      if (this.applyReorderedCompetitors(duel, fight, fightReordered, reorderedDuel)) {
        updatedFights = true;
        this.duelChangedService.isDuelUpdated.next(duel);
      }
    }
    return updatedFights;
  }

  @HostListener('document:keyup', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (event.key === 't' && !this.filterInUse) {
      this.showTimer(!this.timer);
    }
    if (event.key === 'Escape') {
      this.changeProjectMode(false);
    }
  }

  private replaceGroup(group: Group): void { // NOSONAR
    if (group && this.groups) {
      let selectedFightIndex: number | undefined;
      let selectedDuelIndex: number | undefined

      //Corrected selected items
      if (this.selectedFight) {
        for (const _group of this.groups) {
          if (_group.fights.includes(this.selectedFight)) {
            selectedFightIndex = _group.fights.indexOf(this.selectedFight);
          }
        }
        selectedDuelIndex = this.selectedFight?.duels.indexOf(this.selectedDuel!);
      }

      const groupIndex: number = this.groups.map((group: Group) => group.id).indexOf(group.id);
      this.groups.splice(groupIndex, 1, group);
      this.selectedGroup = this.groups[groupIndex];
      this.resetFilter();
      if (this.selectedGroup && this.selectedFight && selectedFightIndex !== undefined) {
        this.selectFight(this.filteredFights.get(this.selectedGroup.id!)![selectedFightIndex]);
      } else {
        this.selectFight(this.selectedFight);
      }
      if (this.selectedFight && selectedDuelIndex !== undefined && this.selectedFight?.duels[selectedDuelIndex]) {
        this.selectDuel(this.selectedFight.duels[selectedDuelIndex]);
      }
    }
  }

  private replaceFight(fight: Fight): void {
    //Replace on filter
    for (const key of this.filteredFights.keys()) {
      const indexOfFight: number = this.filteredFights.get(key)!.findIndex((element: Fight): boolean => element.id === fight.id);
      if (indexOfFight >= 0) {
        this.filteredFights.get(key)![indexOfFight] = fight;
        break;
      }
    }
    //Replace on groups
    for (const group of this.groups) {
      const indexOfFight: number = group.fights.findIndex((element: Fight): boolean => element.id === fight.id);
      if (indexOfFight >= 0) {
        group.fights![indexOfFight] = fight;
        break;
      }
    }
    //Update selected fight
    if (this.selectedFight && this.selectedFight.id === fight.id) {
      this.selectedFight = fight;
      for (const duel of fight.duels) {
        if (this.selectedDuel?.id === duel.id) {
          this.selectedDuel = duel;
          this.duelChangedService.isDuelUpdated.next(duel);
          break;
        }
      }
    }
  }

  private getFights(): Fight[] {
    return this.groups.flatMap((group: Group) => group.fights);
  }

  private getUnties(): Duel[] {
    return this.groups.flatMap((group: Group) => group.unties)
  }

  private getFightsByShiaijo(shiaijo: number): Fight[] {
    return this.groups.filter(group => group.shiaijo === shiaijo || shiaijo === -1).flatMap((group: Group) => group.fights);
  }

  private getUntiesByShiaijo(shiaijo: number): Duel[] {
    return this.groups.filter(group => group.shiaijo === shiaijo || shiaijo === -1).flatMap((group: Group) => group.unties)
  }

  private refreshFights(): void {
    if (this.tournament) {
      this.isWizardEnabled = this.tournament.type !== TournamentType.CUSTOMIZED && this.tournament.type !== TournamentType.CHAMPIONSHIP;
      this.isBracketsEnabled = this.tournament.type === TournamentType.CHAMPIONSHIP;
      if (this.tournamentId) {
        this.groupService.getFromTournament(this.tournamentId).pipe(takeUntil(this.destroySubject)).subscribe((_groups: Group[]): void => {
          if (!_groups) {
            this.messageService.errorMessage('No groups on tournament!');
          } else {
            this.setGroups(_groups);
          }
        });
      }
    }
  }

  private setGroups(groups: Group[]): void {
    groups.sort((a: Group, b: Group): number => {
      if (a.level === b.level) {
        return a.index - b.index;
      }
      return a.level - b.level;
    });
    const fights: Fight[] = groups.flatMap((group: Group) => group.fights);
    for (let fight of fights) {
      for (let duel of fight.duels) {
        if (duel.competitor1?.hasAvatar || duel.competitor2?.hasAvatar) {
          this.showAvatars = true;
        }
      }
    }
    this.groups = groups;

    //Set level tags
    this.setLevelTagVisibility(groups);

    if (groups.length > 0) {
      this.selectedGroup = groups[0];
    }

    this.selectFirstUnfinishedDuel();

    this.resetFilter();
  }

  private setLevelTagVisibility(sortedGroups: Group[]): void {
    const showedLevel: boolean [] = []
    this.showLevelOfGroup = new Map<Group, boolean>();
    for (let group of sortedGroups) {
      if (group.level >= showedLevel.length) {
        showedLevel.push(true);
        //Hide level label if it hasn't fights on any of its groups.
        const groupsOfLevelWithFights: Group[] = sortedGroups.filter((group: Group) => group.level === showedLevel.length - 1 && group.fights.length > 0);
        if (groupsOfLevelWithFights.length === 0) {
          showedLevel[showedLevel.length - 1] = false;
        }
      }
      this.showLevelOfGroup.set(group, showedLevel[group.level]);
      showedLevel[group.level] = false;
    }

    this.showLevelTags = showedLevel.length > 1;
  }

  openBracketsManager(): void {
    if (this.tournament.type === TournamentType.CHAMPIONSHIP) {
      void this.router.navigate(['tournaments/fights/championship'], {
        state: {
          tournamentId: this.tournament.id,
          editionDisabled: this.getFights().length > 0
        }
      });
    }
  }

  generateElements(): void {
    if (this.tournament.type === TournamentType.LEAGUE || this.tournament.type === TournamentType.LOOP ||
      this.tournament.type === TournamentType.KING_OF_THE_MOUNTAIN || this.tournament.type === TournamentType.BUBBLE_SORT
      || this.tournament.type === TournamentType.SENBATSU || this.tournament.type === TournamentType.SWISS) {
      this.openLeagueGeneratorPopup = true;
    } else if (this.tournament.type === TournamentType.CHAMPIONSHIP) {
      this.openBracketsManager();
    }
  }

  isGroupSelected(group: Group): boolean {
    if (!group) {
      return false;
    }
    if (this.selectedGroup?.id === group.id) {
      return true;
    }
    if (this.selectedFight && group.fights?.some((fight: Fight): boolean => fight.id === this.selectedFight?.id)) {
      return true;
    }
    return !!this.selectedDuel && this.getGroup(this.selectedDuel)?.id === group.id;
  }

  isGroupCompleted(group: Group): boolean {
    return !!group && Group.isFinished(group);
  }

  getGroupCardClass(group: Group): string {
    if (this.isGroupSelected(group)) {
      return 'group-selected';
    }
    if (this.isGroupCompleted(group)) {
      return 'group-finished';
    }
    return 'group-pending';
  }

  getDuelDefaultSecondsDuration(): number {
    if (this.tournament) {
      return this.tournament.duelsDuration % 60;
    }
    return 0;
  }

  getDuelDefaultMinutesDuration(): number {
    if (this.tournament) {
      return Math.floor(this.tournament.duelsDuration / 60);
    }
    return 0;
  }

  addElement(): void {
    //Ensure that is selected on the typical case.
    if (this.groups.length === 1) {
      this.selectedGroup = this.groups[0];
    }
    if (this.selectedGroup) {
      this.newFight = new Fight();
      this.newFight.tournament = this.tournament;
      this.newFight.shiaijo = this.selectedGroup.shiaijo;
      this.newFight.level = this.selectedGroup.level;
      this.newFight.duels = [];
      if (this.tournament.type !== TournamentType.SENBATSU) {
        this.openNewFightPopup = true;
      } else {
        this.openSenbatsuFightPopup = true;
      }
    } else {
      this.messageService.warningMessage('errorFightNotSelected');
    }
  }

  openDeleteElement(): void {
    if (this.selectedFight || this.selectedDuel) {
      this.confirmDeleteFights = true;
    }
  }

  getDeleteTeamParams(): { team1: string | undefined, team2: string | undefined } {
    if (this.selectedFight) {
      return {
        team1: !this.swappedTeams ? (this.selectedFight?.team1.name) : (this.selectedFight?.team2.name),
        team2: !this.swappedTeams ? (this.selectedFight?.team2.name) : (this.selectedFight?.team1.name),
      }
    } else if (this.selectedDuel) {
      return {
        team1: !this.swappedTeams ? (this.selectedDuel?.competitor1?.lastname) : (this.selectedDuel?.competitor2?.lastname),
        team2: !this.swappedTeams ? (this.selectedDuel?.competitor2?.lastname) : (this.selectedDuel?.competitor1?.lastname)
      }
    } else {
      return {team1: "", team2: ""};
    }
  }

  deleteElement(): void {
    //Delete undraw.
    if (this.selectedDuel && this.selectedGroup && this.selectedDuel.type === DuelType.UNDRAW) {
      this.selectedGroup.unties.splice(this.selectedGroup.unties.indexOf(this.selectedDuel), 1);
      //Delete the fight.
    } else if (this.selectedFight && this.selectedGroup) {
      this.selectedGroup.fights.splice(this.selectedGroup.fights.indexOf(this.selectedFight), 1);
    }
    if (this.selectedGroup) {
      this.selectedFight = undefined;
      this.groupService.update(this.selectedGroup).subscribe((): void => {
        this.messageService.infoMessage("fightDeleted");
        this.refreshFights();
        this.selectFirstUnfinishedDuel();
      });
    }
  }

  createGroupFight(teams: Team[]): void {
    if (this.tournamentId && teams && teams.length > 0) {
      this.groupService.setTeams(teams).subscribe((_group: Group): void => {
        this.selectedGroup = _group;
        if (this.tournament.type === TournamentType.SENBATSU) {
          this.refreshFights();
          return;
        }
        if (this.tournamentId) {
          this.fightService.create(this.tournamentId, 0).subscribe((fights: Fight[]): void => {
            this.resetFilter();
            this.selectedGroup!.fights = fights;
            this.messageService.infoMessage("infoFightCreated");
            this.refreshFights();
          });
        }
      });
    }
  }

  goBackToTournament(): void {
    void this.router.navigate(['/tournaments'], {});
  }

  selectFight(fight: Fight | undefined): void {
    this.selectedFight = fight;
    if (fight) {
      this.selectedGroup = this.groups.find(group => group.fights.includes(fight));
    } else {
      this.selectedGroup = undefined;
    }
  }

  isFightOver(fight: Fight): boolean {
    if (fight) {
      if (!fight.duels) {
        return false;
      }
      for (const duel of fight.duels) {
        if (!duel.finished) {
          return false;
        }
      }
      return true;
    }
    return false;
  }

  showTeamsClassification(fightsFinished: boolean, showDrawWarningOnOpen: boolean = true): void {
    if (this.groups.length > 0 && this.getFights().length > 0) {
      this.showDrawWarningOnTeamsRankingOpen = showDrawWarningOnOpen;
      this.showTeamsRanking = true;
    }
  }

  showCompetitorsClassification(): void {
    this.showCompetitorsRanking = true;
  }

  downloadPDF(): void {
    if (this.tournament?.id) {
      this.fightService.getFightSummaryPDf(this.tournament.id).subscribe((pdf: Blob): void => {
        const blob: Blob = new Blob([pdf], {type: 'application/pdf'});
        const downloadURL: string = window.URL.createObjectURL(blob);

        const anchor = document.createElement("a");
        anchor.download = "Fight List - " + this.tournament.name + ".pdf";
        anchor.href = downloadURL;
        anchor.click();
      });
    }
  }

  showTimer(show: boolean): void { // NOSONAR
    if (this.canStartFight(this.selectedDuel)) {
      this.timer = show;
      this.resetTimerPosition.next(show);
    }
  }

  setIpponScores(duel: Duel): void { // NOSONAR
    //Put default points.
    if (duel.competitor1 && !duel.competitor2) { // NOSONAR
      duel.competitor1Score = [Score.FUSEN_GACHI, Score.FUSEN_GACHI];
    } else if (duel.competitor2 && !duel.competitor1) { // NOSONAR
      duel.competitor2Score = [Score.FUSEN_GACHI, Score.FUSEN_GACHI];
    }
  }

  removeIpponScores(duel: Duel): void { // NOSONAR
    if (this.isFussenGachiIn(duel.competitor1Score)) { // NOSONAR
      duel.competitor1Score = [];
    }
    if (this.isFussenGachiIn(duel.competitor2Score)) { // NOSONAR
      duel.competitor2Score = [];
    }
  }

  canStartFight(duel: Duel | undefined): boolean { // NOSONAR
    return duel !== undefined && duel?.competitor1 !== null && duel?.competitor2 !== null;
  }

  finishDuel(): void { // NOSONAR
    //Hide member order.
    this.enableMemberOrder(false);
    this.finishedGroup = null;
    if (this.selectedDuel) { // NOSONAR
      this.setIpponScores(this.selectedDuel);
      this.selectedDuel.finished = true;
      this.selectedDuel.finishedAt ??= new Date();
      this.duelService.update(this.selectedDuel).subscribe((): void => {
        this.messageService.infoMessage("infoDuelFinished");
        this.selectedGroup = this.getGroup(this.selectedDuel);
        this.finishedGroup = this.selectedGroup;
        let showClassification: boolean = true;
        if (this.selectedGroup !== null) {
          // Senbatsu, has a limited number of fights
          if (this.tournament.type === TournamentType.SENBATSU) {
            if (this.getFights().length < this.groups[0].teams.length - 1) {
              this.addElement();
            } else {
              this.showFightsFinishedMessage();
            }
          } else if (this.tournament.type === TournamentType.CHAMPIONSHIP && Group.isFinished(this.selectedGroup)) {
            // Tournament, each group must have a winner. Show for each group the winners.
            this.showClassification();
            showClassification = false;
          }
        }
        // King of the mountain. Generate infinite fights.
        if (!this.selectFirstUnfinishedDuel()) {
          this.generateNextFights(showClassification);
        }
      });
    }
  }

  groupRankingToShow(): Group | undefined | null {
    if (this.finishedGroup) {
      return this.finishedGroup;
    }
    return this.selectedGroup;
  }

  unfinishDuel(): void {
    //Hide member order.
    this.enableMemberOrder(false);
    if (this.selectedDuel) {
      this.removeIpponScores(this.selectedDuel);
      this.selectedDuel.finished = false;
      this.selectedDuel.finishedAt = undefined;
      this.duelService.update(this.selectedDuel).subscribe((): void => {
      });
    }
  }

  getGroup(selectedDuel: Duel | undefined): Group | null { // NOSONAR
    if (!selectedDuel) {
      return null;
    }
    for (const group of this.groups) {
      for (const fight of group.fights) {
        for (const duel of fight.duels) {
          if (duel.id === selectedDuel!.id) {
            return group;
          }
        }
        for (const duel of group.unties) {
          if (duel.id === selectedDuel.id) {
            return group;
          }
        }
      }
    }
    return null;
  }

  generateNextFights(showClassification: boolean): void {
    this.fightService.createNext(this.tournamentId!).subscribe((_fights: Fight[]): void => {
      //Null value means that fights are not created due to an existing draw score.
      if (_fights.length > 0) {
        this.refreshFights();
      } else {
        if (showClassification && this.tournament.type !== TournamentType.KING_OF_THE_MOUNTAIN
          && this.tournament.type !== TournamentType.BUBBLE_SORT && this.tournament.type !== TournamentType.SENBATSU) {
          this.showFightsFinishedMessage();
          this.showClassification();
        }
        this.finishTournament(new Date());
      }
    });
  }

  showClassification(): void {
    if ((this.tournament?.teamSize && this.tournament?.teamSize > 1) ||
      (this.tournament && (this.tournament.type === TournamentType.KING_OF_THE_MOUNTAIN || this.tournament.type === TournamentType.SENBATSU
        || this.tournament.type === TournamentType.BUBBLE_SORT || this.tournament.type === TournamentType.CHAMPIONSHIP
        || this.tournament.type === TournamentType.SWISS))) {
      this.showTeamsClassification(true, true);
    } else {
      this.showCompetitorsClassification();
    }
  }

  showFightsFinishedMessage(): void {
    this.messageService.infoMessage("fightsEnded");
  }

  finishTournament(date: Date | undefined): void {
    if (!this.tournament.finishedAt && date) {
      this.tournament.finishedAt = date;
      this.tournamentService.update(this.tournament).pipe(takeUntil(this.destroySubject)).subscribe();
    } else if (!date && this.tournament.finishedAt) {
      this.tournament.finishedAt = undefined
      this.tournamentService.update(this.tournament).pipe(takeUntil(this.destroySubject)).subscribe();
    }
  }

  selectDuel(duel: Duel): void {
    //substitute are not selectable.
    if (!duel.substitute) {
      this.selectedDuel = duel;
      this.duelChangedService.isDuelUpdated.next(duel);
      if (duel) {
        if (duel.duration) {
          this.timeChangedService.isElapsedTimeChanged.next(duel.duration);
        } else {
          this.timeChangedService.isElapsedTimeChanged.next(0);
        }
      }
      if (duel) {
        if (duel.totalDuration) {
          this.timeChangedService.isTotalTimeChanged.next(duel.totalDuration);
        } else {
          this.timeChangedService.isTotalTimeChanged.next(this.tournament?.duelsDuration);
        }
      }
    }
  }

  isOver(duel: Duel): boolean {
    return duel.finished;
  }

  areAllDuelsOver(): boolean {
    const fights: Fight[] = this.getFights();
    const unties: Duel[] = this.getUnties();
    if (fights) {
      for (const fight of fights) {
        for (const duel of fight.duels) {
          if (!duel.finished) {
            return false;
          }
        }
      }
      for (const duel of unties) {
        if (!duel.finished) {
          return false;
        }
      }
    }
    return true;
  }

  selectFirstUnfinishedDuel(): boolean { // NOSONAR
    this.resetFilter();
    const fights: Fight[] = this.getFightsByShiaijo(this.selectedShiaijo);
    const unties: Duel[] = this.getUntiesByShiaijo(this.selectedShiaijo);
    if (fights) {
      for (const fight of fights) {
        for (const duel of unties) {
          if (!duel.finished && !duel.substitute) {
            this.selectedFight = undefined;
            this.selectDuel(duel);
            return true;
          }
        }
        for (const duel of fight.duels) {
          if (!duel.finished && !duel.substitute) {
            this.selectFight(fight);
            this.selectDuel(duel);
            return true;
          }
        }
      }
    }
    return false;
  }

  updateDuelDuration(duelDuration: number): void {
    if (this.selectedDuel) {
      this.selectedDuel.totalDuration = duelDuration;
      this.duelService.update(this.selectedDuel).pipe(takeUntil(this.destroySubject)).subscribe();
    }
  }

  updateDuelElapsedTime(elapsedTime: number, updateBackend: boolean): void {
    if (this.selectedDuel) {
      this.selectedDuel.duration = elapsedTime;
      if (updateBackend) {
        this.duelService.update(this.selectedDuel).pipe(takeUntil(this.destroySubject)).subscribe();
      }
    }
  }

  duelStarted(elapsedTime: number): void {
    if (this.selectedDuel && !this.selectedDuel.duration && !this.selectedDuel.startedAt) {
      this.selectedDuel.duration = elapsedTime;
      this.selectedDuel.startedAt = new Date();
      this.duelService.update(this.selectedDuel).pipe(takeUntil(this.destroySubject)).subscribe();
    }
  }

  showSelectedRelatedButton(): boolean {
    return !(this.selectedFight !== undefined || this.selectedDuel?.type === DuelType.UNDRAW);
  }

  swapColors(): void {
    this.swappedColors = !this.swappedColors;
    if (this.swappedColors) {
      this.userSessionService.enableSwappedColors();
    } else {
      this.userSessionService.disableSwappedColors();
    }
  }

  swapTeams(): void {
    this.swappedTeams = !this.swappedTeams;
    if (this.swappedTeams) {
      this.userSessionService.enableSwappedTeams();
    } else {
      this.userSessionService.disableSwappedTeams();
    }
  }

  enableMemberOrder(enabled: boolean): void {
    this.membersOrder = enabled;
    this.membersOrderChangedService.membersOrderAllowed.next(enabled);
  }

  private normalizeText(value: string | undefined): string {
    if (!value) {
      return '';
    }
    return value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  }

  private matchesParticipant(participant: Participant | undefined, normalizedFilter: string): boolean {
    if (!participant) {
      return false;
    }
    return this.normalizeText(participant.lastname).includes(normalizedFilter)
      || this.normalizeText(participant.name).includes(normalizedFilter)
      || this.normalizeText(participant.idCard).includes(normalizedFilter)
      || this.normalizeText(participant.club?.name).includes(normalizedFilter);
  }

  private matchesFight(fight: Fight, normalizedFilter: string): boolean {
    return this.normalizeText(fight.team1?.name).includes(normalizedFilter)
      || this.normalizeText(fight.team2?.name).includes(normalizedFilter)
      || (fight.team1?.members?.some((user: Participant | undefined): boolean => this.matchesParticipant(user, normalizedFilter)) ?? false)
      || (fight.team2?.members?.some((user: Participant | undefined): boolean => this.matchesParticipant(user, normalizedFilter)) ?? false);
  }

  private matchesUntie(duel: Duel, normalizedFilter: string): boolean {
    return this.matchesParticipant(duel.competitor1, normalizedFilter)
      || this.matchesParticipant(duel.competitor2, normalizedFilter);
  }

  private collectFilteredLevels(): void {
    this.filteredLevels = [];
    for (const fights of this.filteredFights.values()) {
      for (const fight of fights) {
        if (!this.filteredLevels.includes(fight.level)) {
          this.filteredLevels.push(fight.level);
        }
      }
    }
  }

  filter(filter: string): void { // NOSONAR
    const normalizedFilter: string = this.normalizeText(filter);
    this.filteredFights = new Map<number, Fight[]>();
    this.filteredUnties = new Map<number, Duel[]>();

    for (const group of this.groups) {
      const groupFights: Fight[] = group.fights ?? [];
      const groupUnties: Duel[] = group.unties ?? [];

      this.filteredFights.set(group.id!, groupFights.filter((_fight: Fight): boolean =>
        (_fight !== null)
        && (this.selectedShiaijo < 0 || _fight.shiaijo === this.selectedShiaijo)
        && (!this.hideFinishedFights || !this.isFightOver(_fight))
        && this.matchesFight(_fight, normalizedFilter)
      ));

      this.filteredUnties.set(group.id!, groupUnties.filter((_duel: Duel): boolean =>
        (this.selectedShiaijo < 0 || group.shiaijo === this.selectedShiaijo)
        && (!this.hideFinishedFights || !this.isOver(_duel))
        && this.matchesUntie(_duel, normalizedFilter)
      ));
    }

    this.collectFilteredLevels();
  }

  resetFilter(): void {
    this.filter('');
    this.resetFilterValue.next(true);
  }

  getShiaijoTag(): string {
    if (this.selectedShiaijo < 0) {
      return '-';
    }
    return Tournament.SHIAIJO_NAMES[this.selectedShiaijo];
  }


  changeShiaijo(): void {
    this.selectedShiaijo++;
    if (this.tournament.shiaijos && this.selectedShiaijo >= this.tournament.shiaijos) {
      this.selectedShiaijo = -1;
    }
    this.resetFilter();
  }

  protected readonly TournamentType = TournamentType;

  playWhistle() {
    this.audioService.playWhistle();
  }

  stopWhistle() {
    this.audioService.stopWhistle();
  }

  projector() {
    this.changeProjectMode(!this.projectorMode);
  }

  changeProjectMode(mode: boolean) {
    this.projectorMode = mode;
    this.hideFinishedFights = mode;
    this.resetFilter();
    this.projectModeChangedService.isProjectMode.next(mode);
  }

  loadTournamentBanner() {
    if (this.tournament && this.rbacService.isAllowed(this.RbacActivity.SEE_PICTURE)) {
      this.fileService.getTournamentPicture(this.tournament, TournamentImageType.BANNER).subscribe(_picture => {
        if (_picture && !_picture.defaultImage) {
          this.bannerImage = _picture.base64;
        } else {
          this.bannerImage = null;
        }
      });
    }
  }


}
