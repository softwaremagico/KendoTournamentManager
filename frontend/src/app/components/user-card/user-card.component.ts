import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output} from '@angular/core';
import {Participant} from "../../models/participant";
import {RbacService} from "../../services/rbac/rbac.service";
import {RbacActivity} from "../../services/rbac/rbac.activity";
import {RbacBasedComponent} from "../RbacBasedComponent";
import { MatCard, MatCardHeader, MatCardAvatar, MatCardTitle, MatCardSubtitle, MatCardContent } from '@angular/material/card';
import { CdkDrag } from '@angular/cdk/drag-drop';
import { ParticipantPictureComponent } from '../participant-picture/participant-picture.component';
import { BiitIconModule } from '@biit-solutions/wizardry-theme/icon';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'user-card',
    templateUrl: './user-card.component.html',
    styleUrls: ['./user-card.component.scss'],
    imports: [MatCard, CdkDrag, MatCardHeader, ParticipantPictureComponent, MatCardAvatar, MatCardTitle, MatCardSubtitle, BiitIconModule, MatCardContent, HasPermissionPipe]
})
export class UserCardComponent extends RbacBasedComponent {

  @Input()
  user: Participant;

  @Input()
  activity: RbacActivity = RbacActivity.DRAG_PARTICIPANT;

  @Input()
  dragDisabled: boolean = false;

  @Input()
  showAvatar: boolean = false;

  @Input()
  showClub: boolean = true;

  @Output()
  clickEvent: EventEmitter<Participant> = new EventEmitter<Participant>();

  constructor(rbacService: RbacService) {
    super(rbacService);
  }



}
