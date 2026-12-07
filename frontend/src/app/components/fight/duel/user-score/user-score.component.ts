import {ChangeDetectionStrategy, Component, Input} from '@angular/core';
import {Duel} from "../../../../models/duel";
import {DuelType} from "../../../../models/duel-type";
import {Participant} from "../../../../models/participant";
import {Fight} from "../../../../models/fight";
import { ScoreComponent } from './score/score.component';
import { FaultComponent } from './fault/fault.component';
import { ParticipantPictureComponent } from '../../../participant-picture/participant-picture.component';
import { UserNameComponent } from './user-name/user-name.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'user-score',
    templateUrl: './user-score.component.html',
    styleUrls: ['./user-score.component.scss'],
    imports: [ScoreComponent, FaultComponent, ParticipantPictureComponent, UserNameComponent]
})
export class UserScoreComponent {

  @Input()
  fight: Fight;

  @Input()
  duel: Duel;

  @Input()
  duelIndex: number;

  @Input()
  left: boolean;

  @Input()
  swapTeams: boolean;

  @Input()
  showAvatar: boolean = false;

  @Input()
  isSelected: boolean;

  @Input()
  locked: boolean = false;

  @Input()
  projectMode: boolean;

  @Input()
  highlightedParticipantId: number | undefined;

  @Input()
  substitute: boolean = false;

  @Input()
  over: boolean = false;

  participantWindowOpened: boolean = false;

  isUntie(): boolean {
    return this.duel.type === DuelType.UNDRAW;
  }

  getParticipant(): Participant | undefined {
    if (this.left) {
      if (!this.swapTeams) {
        return this.duel.competitor1;
      } else {
        return this.duel.competitor2;
      }
    } else if (!this.swapTeams) {
      return this.duel.competitor2;
    } else {
      return this.duel.competitor1;
    }
  }

  isParticipantPhotoWindowVisible($event: boolean) {
    this.participantWindowOpened = $event;
  }
}
