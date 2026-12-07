import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output} from '@angular/core';
import {Team} from "../../models/team";
import {NameUtilsService} from "../../services/name-utils.service";
import { MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent } from '@angular/material/card';
import { CdkDrag } from '@angular/cdk/drag-drop';
import { NgClass } from '@angular/common';
import { MatTooltip } from '@angular/material/tooltip';
import { BiitIconModule } from '@biit-solutions/wizardry-theme/icon';
import { ParticipantNamePipe } from '../../pipes/visualization/participant-name-pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'team-card',
    templateUrl: './team-card.component.html',
    styleUrls: ['./team-card.component.scss'],
    imports: [MatCard, CdkDrag, NgClass, MatTooltip, MatCardHeader, MatCardTitle, MatCardSubtitle, BiitIconModule, MatCardContent, ParticipantNamePipe]
})
export class TeamCardComponent {

  @Input()
  team: Team;

  @Input()
  minify: boolean = false;

  @Input()
  disableDrag: boolean = false;

  @Output()
  clickEvent: EventEmitter<Team> = new EventEmitter<Team>();

  constructor(protected nameUtils: NameUtilsService) {
  }

}
