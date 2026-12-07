import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges} from '@angular/core';
import {Tournament} from "../../models/tournament";
import {Team} from "../../models/team";
import {Participant} from "../../models/participant";
import {Duel} from "../../models/duel";
import {DuelType} from "../../models/duel-type";
import {UntieAddedService} from "../../services/notifications/untie-added.service";
import {GroupService} from "../../services/group.service";
import {MessageService} from "../../services/message.service";
import {RbacBasedComponent} from "../RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import {takeUntil} from "rxjs";
import { BiitTabGroupModule } from '@biit-solutions/wizardry-theme/navigation';
import { MemberSelectorComponent } from '../basic/member-selector/member-selector.component';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { TranslocoPipe } from '@jsverse/transloco';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'untie-teams',
    templateUrl: './untie-teams.component.html',
    styleUrls: ['./untie-teams.component.scss'],
    imports: [BiitTabGroupModule, MemberSelectorComponent, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class UntieTeamsComponent extends RbacBasedComponent implements OnChanges, OnInit {

  @Input()
  teams: Team[] = [];
  @Input()
  tournament: Tournament;
  @Input()
  groupId: number | undefined;
  @Output() closed: EventEmitter<Duel[]> = new EventEmitter<Duel[]>();

  duels: Duel[];

  totalDuels: number;

  constructor(private readonly untieAddedService: UntieAddedService,
              private readonly groupServices: GroupService, private readonly messageService: MessageService,
              rbacService: RbacService) {
    super(rbacService);
    this.totalDuels = this.getTotalDuels();
    this.duels = [];
  }

  ngOnInit(): void {
    this.initializeDuels();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['teams']) {
      this.totalDuels = this.getTotalDuels();
      this.initializeDuels();
    }
  }

  private initializeDuels(): void {
    this.duels = [];
    for (let i = 0; i < this.getTotalDuels(); i++) {
      const duel: Duel = new Duel();
      duel.totalDuration = this.tournament?.duelsDuration;
      duel.type = DuelType.UNDRAW;
      duel.tournament = this.tournament;
      this.duels[i] = duel;
    }
  }

  getTotalDuels(): number {
    if (this.teams.length === 2) {
      return 1;
    }
    if (this.teams.length > 2) {
      return this.teams.length;
    }
    return 0;
  }

  duelsCompleted(): boolean {
    for (const duel of this.duels) {
      if (!duel.competitor1 || !duel.competitor2) {
        return false;
      }
    }
    return true;
  }

  createFights(): void {
    if (this.groupId) {
      this.groupServices.addUnties(this.groupId, this.duels).pipe(takeUntil(this.destroySubject)).subscribe((): void => {
        this.messageService.infoMessage("addFight");
        this.untieAddedService.isDuelsAdded.next(this.duels);
        this.closed.emit(this.duels);
      });
    }
  }

  closeDialog(): void {
    this.closed.emit([]);
  }

  setCompetitor1(duelIndex: number, participant: Participant[]): void {
    if (!this.duels[duelIndex]) {
      return;
    }
    this.duels[duelIndex].competitor1 = participant[0];
  }

  setCompetitor2(duelIndex: number, participant: Participant[]): void {
    if (!this.duels[duelIndex]) {
      return;
    }
    this.duels[duelIndex].competitor2 = participant[0];
  }
}
