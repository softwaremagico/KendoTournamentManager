import {ChangeDetectionStrategy, AfterViewInit, ChangeDetectorRef, Component} from '@angular/core';
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {AuthenticatedUser} from "../../models/authenticated-user";
import {UserService} from "../../services/user.service";
import {UserRoles} from "../../services/rbac/user-roles";
import {RbacBasedComponent} from "../../components/RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import {DatatableColumn} from "../../models/datatable-column";
import {SystemOverloadService} from "../../services/notifications/system-overload.service";
import {ErrorHandler} from "@biit-solutions/wizardry-theme/utils";
import {BiitSnackbarService, NotificationType} from "@biit-solutions/wizardry-theme/info";
import {combineLatest} from "rxjs";
import {UserSessionService} from "../../services/user-session.service";
import {DatePipe} from "@angular/common";
import {datePipeTransform, translatedLabels} from "../../utils/datatable-translations";
import { BiitDatatableModule } from '@biit-solutions/wizardry-theme/table';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { AuthenticatedUserFormPopupComponent } from './authenticated-user-form-popup/authenticated-user-form-popup.component';
import { AuthenticatedUserRolePopupComponent } from './authenticated-user-role-popup/authenticated-user-role-popup.component';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-authenticated-user-list',
    templateUrl: './authenticated-user-list.component.html',
    styleUrls: ['./authenticated-user-list.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '', alias: 't' }
        }
    ],
    imports: [TranslocoDirective, BiitDatatableModule, BiitIconButtonModule, AuthenticatedUserFormPopupComponent, AuthenticatedUserRolePopupComponent, BiitPopupModule, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class AuthenticatedUserListComponent extends RbacBasedComponent implements AfterViewInit {

  protected readonly AuthenticatedUser = AuthenticatedUser;

  protected columns: DatatableColumn[] = [];
  protected pageSize: number = 10;
  protected pageSizes: number[] = [10, 25, 50, 100];
  protected users: AuthenticatedUser[];
  protected target: AuthenticatedUser | null;
  protected roleSelector: boolean = false;
  protected confirm: boolean = false;

  protected loading: boolean = false;

   constructor(private readonly userService: UserService, rbacService: RbacService, private readonly systemOverloadService: SystemOverloadService,
                private readonly userSessionService: UserSessionService, private readonly transloco: TranslocoService,
                private readonly biitSnackbarService: BiitSnackbarService, private readonly _datePipe: DatePipe,
                private readonly cdr: ChangeDetectorRef) {
     super(rbacService);
   }

  datePipe() {
    return datePipeTransform(this._datePipe);
  }

  ngAfterViewInit() {
    translatedLabels(this.transloco, [
      'id', 'username', 'name', 'lastname', 'roles', 'createdBy', 'createdAt', 'updatedBy', 'updatedAt'
    ]).subscribe(([id, username, name, lastname, roles, createdBy, createdAt, updatedBy, updatedAt]) => {
      this.columns = [
        new DatatableColumn(id, 'id', false, 80),
        new DatatableColumn(name, 'name'),
        new DatatableColumn(lastname, 'lastname'),
        new DatatableColumn(username, 'username'),
        new DatatableColumn(roles, 'roles'),
        new DatatableColumn(createdBy, 'createdBy', false),
        new DatatableColumn(createdAt, 'createdAt', undefined, undefined, undefined, this.datePipe()),
        new DatatableColumn(updatedBy, 'updatedBy', false),
        new DatatableColumn(updatedAt, 'updatedAt', false, undefined, undefined, this.datePipe())
      ];
      this.loadData();
    });
  }

   loadData(): void {
     this.loading = true;
     this.systemOverloadService.isTransactionalBusy.next(true);
     this.userService.getAll().subscribe({
       next: (_users: AuthenticatedUser[]): void => {
         this.users = _users.map(_user => AuthenticatedUser.clone(_user));
         this.cdr.markForCheck();
       },
       error: error => ErrorHandler.notify(error, this.transloco as never, this.biitSnackbarService)
     }).add(() => {
       this.loading = false;
       this.systemOverloadService.isTransactionalBusy.next(false);
     });
   }

  addElement(): void {
    const authenticatedUser: AuthenticatedUser = new AuthenticatedUser();
    authenticatedUser.roles[0] = UserRoles.VIEWER;
    this.target = authenticatedUser;
  }

  editElement(authenticatedUser: AuthenticatedUser): void {
    if (authenticatedUser) {
      this.target = authenticatedUser;
    }
  }

  deleteElement(authenticatedUsers: AuthenticatedUser[], confirmed: boolean): void {
    if (authenticatedUsers.some(user => user.username === this.userSessionService.getUser()?.username)) {
      this.biitSnackbarService.showNotification(this.transloco.translate('youCannotDeleteYourself'), NotificationType.WARNING);
      return;
    }
    if (authenticatedUsers) {
      combineLatest(authenticatedUsers.map(authenticatedUser => this.userService.delete(authenticatedUser))).subscribe({
        next: (): void => {
          this.confirm = false;
          this.loadData();
          this.transloco.selectTranslate('infoAuthenticatedUserDeleted').subscribe(
            translation => {
              this.biitSnackbarService.showNotification(translation, NotificationType.SUCCESS);
            }
          );
        },
        error: error => ErrorHandler.notify(error, this.transloco as never, this.biitSnackbarService)
      });
    }
  }

  getUserNames(authenticatedUsers: AuthenticatedUser[]): string {
    if (authenticatedUsers) {
      return authenticatedUsers.map(authenticatedUser => authenticatedUser.username).join(', ');
    }
    return "";
  }

  onSaved(authenticatedUser: AuthenticatedUser) {
    //Saved already on the popup.
    this.biitSnackbarService.showNotification(this.transloco.translate('infoAuthenticatedUserStored'), NotificationType.INFO);
    this.loadData();
    this.target = null;
  }
}
