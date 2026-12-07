import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Tournament} from "../../../../models/tournament";
import { BiitProgressBarType, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import {TournamentExtendedProperty} from "../../../../models/tournament-extended-property.model";
import {TournamentExtraPropertyKey} from "../../../../models/tournament-extra-property-key";
import {TournamentExtendedPropertiesService} from "../../../../services/tournament-extended-properties.service";
import {RbacBasedComponent} from "../../../../components/RbacBasedComponent";
import {RbacService} from "../../../../services/rbac/rbac.service";
import {MessageService} from "../../../../services/message.service";
import {FileService} from "../../../../services/file.service";
import {ImageCompression} from "../../../../models/image-compression";
import {TournamentImageType} from "../../../../models/tournament-image-type";
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {Participant} from "../../../../models/participant";
import {TournamentService} from "../../../../services/tournament.service";
import {takeUntil} from "rxjs";
import { BiitTabGroupModule } from '@biit-solutions/wizardry-theme/navigation';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { HasPermissionPipe } from '../../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-images',
    templateUrl: './tournament-images.component.html',
    styleUrls: ['./tournament-images.component.scss'],
    imports: [BiitProgressBarModule, TranslocoDirective, BiitTabGroupModule, BiitIconButtonModule, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class TournamentImagesComponent extends RbacBasedComponent implements OnInit {
  @Input()
  tournament: Tournament;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();
  protected BiitProgressBarType = BiitProgressBarType;
  protected loading: boolean = false;
  protected diplomaImage: string | null;
  protected bannerImage: string | null;
  protected accreditationImage: string | null;
  protected defaultPhotoImage: string | null;
  protected componentHeight: number = 600; //Same as CSS
  protected nameLine: number = 300;

  protected readonly TournamentImageType = TournamentImageType;

  constructor(rbacService: RbacService,
              public messageService: MessageService, public fileService: FileService, public transloco: TranslocoService,
              private readonly tournamentExtendedPropertiesService: TournamentExtendedPropertiesService, private readonly tournamentService: TournamentService) {
    super(rbacService);
  }

  ngOnInit(): void {
    this.refreshNameLine();
    this.refreshImages();
  }

  handleFileInput(event: Event, tournamentImageType: TournamentImageType) {
    const element = event.currentTarget as HTMLInputElement;
    let fileList: FileList | null = element.files;
    if (fileList) {
      const file: File | null = fileList.item(0);
      if (!file || file.size < 4096 || file.size > 2097152) {
        const parameters: object = {minSize: '4096', maxSize: '' + (2097152 / (1024 * 1024))};
        this.messageService.errorMessage(this.transloco.translate('invalidFileSize', parameters));
      } else {
        const imageCompression: ImageCompression | undefined = ImageCompression.getByType(file.type);
        if (imageCompression) {
          this.fileService.setTournamentFilePicture(file, this.tournament, tournamentImageType, imageCompression).pipe(takeUntil(this.destroySubject)).subscribe(_picture => {
            this.messageService.infoMessage('infoPictureStored');
            if (tournamentImageType === TournamentImageType.ACCREDITATION) {
              this.accreditationImage = _picture.base64;
            } else if (tournamentImageType === TournamentImageType.BANNER) {
              this.bannerImage = _picture.base64;
            } else if (tournamentImageType === TournamentImageType.DIPLOMA) {
              this.diplomaImage = _picture.base64;
            } else if (tournamentImageType === TournamentImageType.PHOTO) {
              this.defaultPhotoImage = _picture.base64;
            }
          });
        } else {
          this.messageService.errorMessage('invalidFileSize');
        }
      }
    }
  }

  private refreshNameLine() {
    this.tournamentExtendedPropertiesService.getByTournamentAndKey(this.tournament, TournamentExtraPropertyKey.DIPLOMA_NAME_HEIGHT).pipe(takeUntil(this.destroySubject)).subscribe(_tournamentProperty => {
      if (_tournamentProperty) {
        this.nameLine = Number.parseFloat(_tournamentProperty.propertyValue) * 100;
        if (this.nameLine === 0) {
          this.nameLine = this.componentHeight / 2;
        }
      } else {
        this.nameLine = 50;
      }
    });
  }

  private refreshImages() {
    this.fileService.getTournamentPicture(this.tournament, TournamentImageType.DIPLOMA).pipe(takeUntil(this.destroySubject)).subscribe(_picture => {
      if (_picture) {
        this.diplomaImage = _picture.base64;
      } else {
        this.diplomaImage = null;
      }
    });
    this.fileService.getTournamentPicture(this.tournament, TournamentImageType.BANNER).pipe(takeUntil(this.destroySubject)).subscribe(_picture => {
      if (_picture) {
        this.bannerImage = _picture.base64;
      } else {
        this.bannerImage = null;
      }
    });
    this.fileService.getTournamentPicture(this.tournament, TournamentImageType.PHOTO).pipe(takeUntil(this.destroySubject)).subscribe(_picture => {
      if (_picture) {
        this.defaultPhotoImage = _picture.base64;
      } else {
        this.defaultPhotoImage = null;
      }
    });
    this.fileService.getTournamentPicture(this.tournament, TournamentImageType.ACCREDITATION).pipe(takeUntil(this.destroySubject)).subscribe(_picture => {
      if (_picture) {
        this.accreditationImage = _picture.base64;
      } else {
        this.accreditationImage = null;
      }
    });
  }

  moveLineUp() {
    this.nameLine++;
    this.updateNamePosition();
  }

  moveLineUpFast() {
    this.nameLine += 5;
    this.updateNamePosition();
  }

  moveLineDown() {
    this.nameLine--;
    this.updateNamePosition();
  }

  moveLineDownFast() {
    this.nameLine -= 5;
    this.updateNamePosition();
  }

  getLinePosition(): number {
    return Math.ceil(this.componentHeight * 0.99 - (this.componentHeight * 0.99 * (this.nameLine / 100)));
  }

  updateNamePosition() {
    if (this.nameLine < 0) {
      this.nameLine = 0;
    }
    if (this.nameLine > 100) {
      this.nameLine = 100;
    }
    const tournamentProperty: TournamentExtendedProperty = new TournamentExtendedProperty();
    tournamentProperty.tournament = this.tournament;
    tournamentProperty.propertyValue = (this.nameLine / 100).toString();
    tournamentProperty.propertyKey = TournamentExtraPropertyKey.DIPLOMA_NAME_HEIGHT;
    this.tournamentExtendedPropertiesService.update(tournamentProperty).pipe(takeUntil(this.destroySubject)).subscribe();
  }

  deletePicture(imageType: TournamentImageType) {
    this.fileService.deleteTournamentPicture(this.tournament, imageType).pipe(takeUntil(this.destroySubject)).subscribe(_picture => {
      this.messageService.infoMessage('pictureDeleted');
      this.refreshImages();
    });
  }

  private downloadPdfPreview(pdf$: import("rxjs").Observable<Blob>, fileName: string): void {
    pdf$.pipe(takeUntil(this.destroySubject)).subscribe((html: Blob) => {
      const blob: Blob = new Blob([html], {type: 'application/pdf'});
      const downloadURL: string = window.URL.createObjectURL(blob);

      const anchor: HTMLAnchorElement = document.createElement("a");
      anchor.download = fileName;
      anchor.href = downloadURL;
      anchor.click();
    });
  }

  downloadPreview(insertedTournamentImageType: TournamentImageType) {
    if (this.tournament!.id) {
      const participant: Participant = new Participant();

      const res: string = this.transloco.translate('nameExample');
      const names: string[] = res.split(' ');
      participant.name = names[0];
      participant.lastname = names[1];

      if (insertedTournamentImageType === TournamentImageType.DIPLOMA) {
        this.downloadPdfPreview(
          this.tournamentService.getParticipantDiploma(this.tournament.id, participant),
          `${insertedTournamentImageType}.pdf`
        );
      } else {
        this.downloadPdfPreview(
          this.tournamentService.getParticipantAccreditation(this.tournament.id, participant, undefined),
          `${insertedTournamentImageType}.pdf`
        );
      }
    }
  }
}
