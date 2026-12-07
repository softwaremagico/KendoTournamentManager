import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {RbacBasedComponent} from "../../../../components/RbacBasedComponent";
import {RbacService} from "../../../../services/rbac/rbac.service";
import { WebcamImage, WebcamInitError, WebcamModule } from "ngx-webcam";
import {Observable, Subject} from 'rxjs';
import {MessageService} from "../../../../services/message.service";
import {FileService} from "../../../../services/file.service";
import {Participant} from "../../../../models/participant";
import {ParticipantImage} from "../../../../models/participant-image.model";
import {PictureUpdatedService} from "../../../../services/notifications/picture-updated.service";
import { TranslocoService, TranslocoPipe } from "@jsverse/transloco";
import {ImageFormat} from "../../../../models/image-format";
import { FloatingDeleteButtonComponent } from '../../../../components/floating-delete-button/floating-delete-button.component';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { HasPermissionPipe } from '../../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'participant-picture',
    templateUrl: './participant-picture-dialog-box.component.html',
    styleUrls: ['./participant-picture-dialog-box.component.scss'],
    imports: [WebcamModule, FloatingDeleteButtonComponent, BiitIconButtonModule, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class ParticipantPictureDialogBoxComponent extends RbacBasedComponent implements OnInit {
  pictures: Array<string> = [];
  selectedPicture: number | undefined = undefined;
  @Input()
  participant: Participant;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();
  imageType: string = "image/png";
  modes: string[] = ["environment", "user"];
  facingMode: number = 0;  //Set back camera
  videoOptions: MediaTrackConstraints = {};
  availableCameras: number;

  @Output()
  public imageClicked = new EventEmitter<WebcamImage>();
  private readonly pictureGenerated: Subject<void> = new Subject<void>();

  constructor(rbacService: RbacService, public readonly messageService: MessageService, private readonly fileService: FileService,
              private readonly translateService: TranslocoService, private readonly pictureUpdatedService: PictureUpdatedService) {
    super(rbacService);
  }

  ngOnInit(): void {
    this.selectCamera();
    navigator.mediaDevices.enumerateDevices().then((devices: MediaDeviceInfo[]): void => {
      this.availableCameras = devices.filter((device: MediaDeviceInfo): boolean => device.kind === "videoinput").length;
    }).catch(() => console.error('Cannot select camera!'));
  }

  closeDialog(): void {
    this.closed.emit();
  }

  public takePicture(): void {
    this.pictureGenerated.next();
    this.selectedPicture = this.pictures.length - 1;
  }

  public switchCamera(): void {
    this.facingMode = (this.facingMode + 1) % this.modes.length;
    this.selectCamera();
  }

  private selectCamera(): void {
    this.videoOptions.facingMode = {ideal: this.modes[this.facingMode]};
  }

  public errorHandler(error: WebcamInitError): void {
    if (error.mediaStreamError?.name === 'NotFoundError') {
      this.messageService.warningMessage('cameraNotFound');
    } else {
      this.messageService.errorMessage(error.message);
    }
  }

  public pictureHandler(webcamImage: WebcamImage): void {
    this.pictures.push(webcamImage.imageAsDataUrl);
    //Only store last 5 pictures.
    if (this.pictures.length > 5) {
      this.pictures.splice(0, 1);
    }
    this.imageClicked.emit(webcamImage);
  }

  public saveImage(): void {
    if (this.pictures.length > 0 && this.selectedPicture !== undefined) {
      const imageDataAsBase64: string = this.pictures[this.selectedPicture];
      if (imageDataAsBase64.length > 1) {
        const image: ParticipantImage = new ParticipantImage();
        image.imageFormat = ImageFormat.BASE64;
        image.participant = this.participant;
        image.base64 = imageDataAsBase64;
        this.fileService.setBase64Picture(image).subscribe((_picture: ParticipantImage): void => {
          this.messageService.infoMessage('infoPictureStored');
          this.pictureUpdatedService.isPictureUpdated.next(_picture.base64);
          this.participant.hasAvatar = true;
          this.closeDialog();
        });
      }
    }
  }

  public get clickOnCamera(): Observable<void> {
    return this.pictureGenerated.asObservable();
  }

  selectImage(index: number): void {
    if (this.selectedPicture !== index) {
      this.selectedPicture = index;
    } else {
      this.selectedPicture = undefined;
    }
  }

  handleFileInput(event: Event): void {
    const element: HTMLInputElement = event.currentTarget as HTMLInputElement;
    let fileList: FileList | null = element.files;
    if (fileList) {
      const file: File | null = fileList.item(0);
      if (!file || file.size < 4096 || file.size > 2097152) {
        const parameters: object = {minSize: '4096', maxSize: '' + (2097152 / (1024 * 1024))};
        this.messageService.errorMessage(this.translateService.translate('invalidFileSize', parameters));
      } else {
        this.fileService.setParticipantFilePicture(file, this.participant).subscribe((_picture: ParticipantImage): void => {
          this.messageService.infoMessage('infoPictureStored');
          this.pictureUpdatedService.isPictureUpdated.next(_picture.base64);
          this.closeDialog();
        });
      }
    }
  }

  deletePicture() {
    this.fileService.deleteParticipantPicture(this.participant).subscribe((): void => {
      this.messageService.infoMessage("pictureDeleted");
    });
  }
}
