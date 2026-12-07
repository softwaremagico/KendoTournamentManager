import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output} from '@angular/core';
import {AuthenticatedUser} from "../../../models/authenticated-user";
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective } from '@jsverse/transloco';
import {
  AuthenticatedUserFormValidationFields
} from "../../../forms/authenticated-user-form/authenticated-user-form-validation-fields";
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { AuthenticatedUserFormComponent } from '../../../forms/authenticated-user-form/authenticated-user-form.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'authenticated-user-form-popup',
    templateUrl: './authenticated-user-form-popup.component.html',
    styleUrls: ['./authenticated-user-form-popup.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '/', alias: 't' }
        }
    ],
    imports: [TranslocoDirective, BiitPopupModule, AuthenticatedUserFormComponent]
})
export class AuthenticatedUserFormPopupComponent {
  @Input() user: AuthenticatedUser;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();
  @Output() saved: EventEmitter<AuthenticatedUser> = new EventEmitter<AuthenticatedUser>();
  @Output() errorEvent: EventEmitter<any> = new EventEmitter<any>();

  protected errors: Map<AuthenticatedUserFormValidationFields, string> = new Map<AuthenticatedUserFormValidationFields, string>();

  constructor(protected transloco: TranslocoService) {
  }

}
