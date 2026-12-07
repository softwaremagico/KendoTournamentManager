import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {AuthenticatedUser} from "../../../models/authenticated-user";
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {UserRoles} from "../../../services/rbac/user-roles";
import {RbacService} from "../../../services/rbac/rbac.service";
import {RbacBasedComponent} from "../../../components/RbacBasedComponent";
import {UserService} from "../../../services/user.service";
import {MessageService} from "../../../services/message.service";
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { BiitDropdownModule } from '@biit-solutions/wizardry-theme/inputs';
import { FormsModule } from '@angular/forms';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { DropdownInterfacePipe } from '../../../pipes/dropdown-interface-pipe/dropdown-interface.pipe';
import { HasPermissionPipe } from '../../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'authenticated-user-role-popup',
    templateUrl: './authenticated-user-role-popup.component.html',
    styleUrls: ['./authenticated-user-role-popup.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '/', alias: 't' }
        }
    ],
    imports: [TranslocoDirective, BiitPopupModule, BiitDropdownModule, FormsModule, BiitButtonModule, TranslocoPipe, DropdownInterfacePipe, HasPermissionPipe]
})
export class AuthenticatedUserRolePopupComponent extends RbacBasedComponent implements OnInit {
  @Input() user: AuthenticatedUser | null;
  @Output() closed: EventEmitter<void> = new EventEmitter<void>();
  @Output() saved: EventEmitter<void> = new EventEmitter<void>();
  protected translatedRoles: { value: string, label: string, description: string }[] = [];
  selectedRole: string;

  constructor(rbacService: RbacService, private readonly transloco: TranslocoService, private readonly userService: UserService,
              private readonly messageService: MessageService) {
    super(rbacService);
  }


  ngOnInit() {
    this.translateRoles();
    if (this.user) {
      this.selectedRole = this.user.roles[0];
    }
  }

  private translateRoles() {
    for (let role of UserRoles.toArray().filter(role => role !== UserRoles.SUPER_ADMIN)) {
      this.translatedRoles.push({
        value: role,
        label: this.transloco.translate(role.toLowerCase()),
        description: this.transloco.translate(role.toLowerCase() + "Hint")
      })
    }
  }

  closeDialog(): void {
    this.closed.emit();
  }

  saveAction() {
    if (this.user) {
      const userRole: UserRoles | undefined = UserRoles.getByKey(this.selectedRole);
      if (userRole) {
        this.user.roles = [];
        this.user.roles.push(userRole);
        this.userService.update(this.user).subscribe((_user: AuthenticatedUser) => {
            this.messageService.infoMessage("roleChanged");
            this.saved.emit();
          }
        );
      }
    }
  }
}
