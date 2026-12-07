import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {AuthenticatedUser} from "../../../models/authenticated-user";
import {UserSessionService} from "../../../services/user-session.service";
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective } from "@jsverse/transloco";
import {Participant} from "../../../models/participant";
import {ParticipantFormValidationFields} from "../../../forms/participant-form/participant-form-validation-fields";
import {CsvService} from "../../../services/csv-service";
import {BiitSnackbarService, NotificationType} from "@biit-solutions/wizardry-theme/info";
import {RbacActivity} from "../../../services/rbac/rbac.activity";
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { ParticipantFormComponent } from '../../../forms/participant-form/participant-form.component';
import { BiitActionButtonModule, BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { HasPermissionPipe } from '../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'participant-form-popup',
    templateUrl: './participant-form-popup.component.html',
    styleUrls: ['./participant-form-popup.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '/', alias: 't' }
        }
    ],
    imports: [TranslocoDirective, BiitPopupModule, ParticipantFormComponent, BiitActionButtonModule, BiitIconButtonModule, MatButton, MatIcon, HasPermissionPipe]
})
export class ParticipantFormPopupComponent implements OnInit {
  @Input() participant: Participant;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();
  @Output() saved: EventEmitter<Participant> = new EventEmitter<Participant>();
  @Output() errorEvent: EventEmitter<unknown> = new EventEmitter<unknown>();

  protected RbacActivity = RbacActivity;

  protected errors: Map<ParticipantFormValidationFields, string> = new Map<ParticipantFormValidationFields, string>();
  protected loggedUser: AuthenticatedUser | undefined;

  constructor(protected sessionService: UserSessionService, private readonly csvService: CsvService,
              private readonly biitSnackbarService: BiitSnackbarService, protected transloco: TranslocoService) {
  }

  ngOnInit(): void {
    this.loggedUser = this.sessionService.getUser();
  }

  handleFileInput(event: Event): void {
    const element: HTMLInputElement = event.currentTarget as HTMLInputElement;
    const file: File | null | undefined = element.files?.item(0);
    if (!file) {
      return;
    }

    this.csvService.addParticipants(file).subscribe({
      next: _participants => {
        if (_participants.length === 0) {
          this.biitSnackbarService.showNotification(this.transloco.translate('infoParticipantStored'), NotificationType.SUCCESS);
          this.saved.emit();
        } else {
          const parameters: object = {element: _participants[0].name};
          this.biitSnackbarService.showNotification(this.transloco.translate('failedOnCsvField', parameters), NotificationType.ERROR);
        }
      },
      error: error => {
        this.biitSnackbarService.showNotification(this.transloco.translate('failedOnCsvField', {element: file.name}), NotificationType.ERROR);
        this.errorEvent.emit(error);
      }
    });
  }
}
