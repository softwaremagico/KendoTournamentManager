import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective } from '@jsverse/transloco';
import {AuthenticatedUser} from "../../../models/authenticated-user";
import {UserSessionService} from "../../../services/user-session.service";
import {Club} from "../../../models/club";
import {ClubFormValidationFields} from "../../../forms/club-form/club-form-validation-fields";
import {CsvService} from "../../../services/csv-service";
import {BiitSnackbarService, NotificationType} from "@biit-solutions/wizardry-theme/info";
import {RbacActivity} from "../../../services/rbac/rbac.activity";
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { ClubFormComponent } from '../../../forms/club-form/club-form.component';
import { BiitActionButtonModule, BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { HasPermissionPipe } from '../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'club-form-popup',
    templateUrl: './club-form-popup.component.html',
    styleUrls: ['./club-form-popup.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '/', alias: 't' }
        }
    ],
    imports: [TranslocoDirective, BiitPopupModule, ClubFormComponent, BiitActionButtonModule, BiitIconButtonModule, MatButton, MatIcon, HasPermissionPipe]
})
export class ClubFormPopupComponent implements OnInit {
  @Input() club: Club;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();
  @Output() saved: EventEmitter<Club> = new EventEmitter<Club>();
  error: EventEmitter<unknown> = new EventEmitter<unknown>();

  protected errors: Map<ClubFormValidationFields, string> = new Map<ClubFormValidationFields, string>();
  protected loggedUser: AuthenticatedUser | undefined;

  constructor(protected sessionService: UserSessionService, private readonly csvService: CsvService,
              private readonly biitSnackbarService: BiitSnackbarService, protected transloco: TranslocoService) {
  }

  ngOnInit(): void {
    this.loggedUser = this.sessionService.getUser();
  }

  handleFileInput(event: Event) {
    const element = event.currentTarget as HTMLInputElement;
    let fileList: FileList | null = element.files;
    if (fileList) {
      const file: File | null = fileList.item(0);
      if (file) {
        this.csvService.addClubs(file).subscribe(_clubs => {
          if (_clubs.length === 0) {
            this.transloco.selectTranslate('clubStored').subscribe(
              translation => {
                this.biitSnackbarService.showNotification(translation, NotificationType.SUCCESS);
              }
            );
            this.saved.emit();
          } else {
            const parameters: object = {element: _clubs[0].name};
            this.transloco.selectTranslate('failedOnCsvField', parameters).subscribe(
              translation => {
                this.biitSnackbarService.showNotification(translation, NotificationType.ERROR);
              }
            );
          }
        });
      }
    }
  }

  protected readonly RbacActivity = RbacActivity;
}
