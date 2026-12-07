import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Participant} from "../../models/participant";
import {FileService} from "../../services/file.service";
import {NameUtilsService} from "../../services/name-utils.service";
import {ParticipantImage} from "../../models/participant-image.model";
import {KendoComponent} from "../kendo-component";
import {takeUntil} from "rxjs";
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { PictureDialogBoxComponent } from './picture-dialog-box/picture-dialog-box.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'participant-picture',
    templateUrl: './participant-picture.component.html',
    styleUrls: ['./participant-picture.component.scss'],
    imports: [BiitPopupModule, PictureDialogBoxComponent]
})
export class ParticipantPictureComponent extends KendoComponent implements OnInit {

  @Input()
  participant: Participant | undefined;

  @Output()
  windowOpened: EventEmitter<boolean> = new EventEmitter<boolean>();

  participantPicture: string | undefined;
  participantInitials: string;

  participantWindowOpened: boolean = false;


  constructor(private readonly fileService: FileService, private readonly nameUtils: NameUtilsService) {
    super();
  }

  ngOnInit(): void {
    if (this.participant?.hasAvatar) {
      this.fileService.getParticipantPicture(this.participant).pipe(takeUntil(this.destroySubject)).subscribe((_picture: ParticipantImage): void => {
        if (_picture) {
          this.participantPicture = _picture.base64;
        } else {
          this.participantPicture = undefined;
        }
      });
    } else {
      this.participantPicture = undefined;
    }
    if (this.participant) {
      this.participantInitials = this.nameUtils.getInitials(this.participant);
    }
  }

  public get circleStyle(): string {
    if (this.participant) {
      return "background-color: " + this.getBackgroundColor(this.participant) + " color:" + this.getFontColor(this.participant);
    } else {
      return "";
    }
  }

  private getBackgroundColor(participant: Participant): string {
    let color = 'rgb(';
    if (participant.id) {
      const seed = Math.abs(participant.id);
      const mainColor = seed % 135 + 120;
      const evenOffset = mainColor % 2 === 0 ? mainColor - 50 + seed % 30 : mainColor + 20 + seed % 30;
      const fallbackOffset = mainColor < 205 ? mainColor + 50 - seed % 30 : mainColor - 50 + seed % 30;
      const secondaryColor = mainColor > 170 && mainColor < 205 ? evenOffset : fallbackOffset;
      const thirdColor = mainColor + ((participant.id % 25) * (seed % 2 === 0 || seed > 230 ? -1 : 1));
      const channelIndex = seed % 3;
      color += this.channel(channelIndex, mainColor, secondaryColor, thirdColor, 0, 1) + ", ";
      color += this.channel(channelIndex, mainColor, secondaryColor, thirdColor, 1, 2) + ", ";
      color += this.channel(channelIndex, mainColor, secondaryColor, thirdColor, 2, 0);
    } else {
      color += "255, 255, 255";
    }
    color += ');';
    return color;
  }

  private getFontColor(participant: Participant): string {
    let color = 'rgb(';
    if (participant.id) {
      const seed = Math.abs(participant.id);
      const mainColor = seed % 100;
      const secondaryColor = 100 - seed % 100;
      const thirdColor = mainColor > 10 ? mainColor - 10 + seed % 30 : mainColor + seed % 30;
      const channelIndex = seed % 3;
      color += this.channel(channelIndex, mainColor, secondaryColor, thirdColor, 0, 1) + ", ";
      color += this.channel(channelIndex, mainColor, secondaryColor, thirdColor, 1, 2) + ", ";
      color += this.channel(channelIndex, mainColor, secondaryColor, thirdColor, 2, 0);
    } else {
      color += "255, 255, 255";
    }
    color += ');';
    return color;
  }

  private channel(channelIndex: number, mainColor: number, secondaryColor: number, thirdColor: number,
                  mainIndex: number, secondaryIndex: number): number {
    if (channelIndex === mainIndex) {
      return mainColor;
    }
    if (channelIndex === secondaryIndex) {
      return secondaryColor;
    }
    return thirdColor;
  }

  openImage(opened: boolean): void {
    this.participantWindowOpened = opened;
    this.windowOpened.emit(opened);
  }
}
