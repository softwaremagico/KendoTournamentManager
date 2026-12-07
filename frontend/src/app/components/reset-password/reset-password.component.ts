import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import { Type, BiitInputTextModule } from "@biit-solutions/wizardry-theme/inputs";
import {InputLimits} from "../../utils/input-limits";
import {PasswordFormValidationFields} from "./password-form-validation-fields";
import {AuthenticatedUser} from "../../models/authenticated-user";
import {UserService} from "../../services/user.service";
import { provideTranslocoScope, TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {UserSessionService} from "../../services/user-session.service";
import {PasswordGenerator} from "../../utils/random/password-generator";
import {RbacActivity} from "../../services/rbac/rbac.activity";
import {MessageService} from "../../services/message.service";
import { BiitProgressBarType, BiitSnackbarService, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import { FormsModule } from '@angular/forms';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';
import { MapGetPipeModule } from '@biit-solutions/wizardry-theme/utils';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'reset-password',
    templateUrl: './reset-password.component.html',
    styleUrls: ['./reset-password.component.scss'],
    providers: [provideTranslocoScope({ scope: '/', alias: '' }), provideTranslocoScope({ scope: 'validation', alias: 'v' })],
    imports: [TranslocoDirective, BiitProgressBarModule, BiitInputTextModule, FormsModule, BiitButtonModule, TranslocoPipe, HasPermissionPipe, MapGetPipeModule]
})
export class ResetPasswordComponent implements OnInit {

  @Input() user: AuthenticatedUser;
  @Input() @Output() saved: EventEmitter<AuthenticatedUser> = new EventEmitter<AuthenticatedUser>();
  @Input() @Output() errorEvent: EventEmitter<any> = new EventEmitter<any>();
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();

  protected PASSWORD_MAX_LENGTH: number = InputLimits.MAX_NORMAL_FIELD_LENGTH;

  protected readonly password: string[] = ["", ""];
  protected readonly Type = Type;
  protected readonly errors: Map<PasswordFormValidationFields, string> = new Map<PasswordFormValidationFields, string>();
  protected readonly complete = false;

  loadingGlobal: boolean = false;

  protected readonly PasswordFormValidationFields = PasswordFormValidationFields;
  protected readonly RbacActivity = RbacActivity;


  protected pwdVerification: string = '';
  protected newPassword: string;
  protected readonly oldPassword: string;
  protected loggedUser: AuthenticatedUser | undefined;


  constructor(private readonly userService: UserService,
              protected readonly sessionService: UserSessionService,
              protected readonly transloco: TranslocoService,
              private readonly biitSnackbarService: BiitSnackbarService,
              private readonly messageService: MessageService) {
  }

  ngOnInit(): void {
    this.loggedUser = this.sessionService.getUser();
    if (!this.user?.id) {
      this.generatePassword();
    }
  }

  protected generatePassword(): void {
    if (this.user) {
      this.newPassword = PasswordGenerator.generate();
      this.pwdVerification = this.newPassword;
    }
  }

  close() {
    this.closed.emit();
  }

  changePassword(): void {
    if (this.validate()) {
      this.loadingGlobal = true;
      this.userService.updatePassword(this.oldPassword, this.newPassword).subscribe(()=>{
        this.messageService.infoMessage('infoAuthenticatedUserUpdated');
        this.close();
      }).add(() => this.loadingGlobal = false);
    }
  }

  protected validate(): boolean {
    let verdict: boolean = true;
    if (!this.oldPassword) {
      verdict = false;
      this.errors.set(PasswordFormValidationFields.OLD_PASSWORD_MANDATORY, this.transloco.translate(`v.dataIsMandatory`));
    }
    if (!this.newPassword) {
      verdict = false;
      this.errors.set(PasswordFormValidationFields.PASSWORD_MANDATORY, this.transloco.translate(`v.dataIsMandatory`));
    }
    if (this.pwdVerification !== this.newPassword) {
      verdict = false;
      this.errors.set(PasswordFormValidationFields.PASSWORD_MISMATCH, this.transloco.translate(`v.credentialsMismatch`));
    }
    return verdict;
  }

  protected readonly BiitProgressBarType = BiitProgressBarType;
}
