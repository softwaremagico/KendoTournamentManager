import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';

import {LoginService} from "../../services/login.service";
import {ActivatedRoute, Router} from "@angular/router";
import {UntypedFormBuilder, UntypedFormGroup, Validators} from "@angular/forms";
import {MessageService} from "../../services/message.service";
import {LoggerService} from "../../services/logger.service";
import {AuthenticatedUser} from "../../models/authenticated-user";
import {InfoService} from "../../services/info.service";
import {TranslocoService} from '@jsverse/transloco';
import {EnvironmentService} from "../../environment.service";
import { BiitProgressBarType, BiitProgressBarModule } from "@biit-solutions/wizardry-theme/info";
import {BiitLogin} from "@biit-solutions/wizardry-theme/models";
import {UserSessionService} from "../../services/user-session.service";
import {Constants} from "../../constants";
import {ActivityService} from "../../services/rbac/activity.service";
import packageJson from '../../../../package.json';
import { BiitLoginModule } from '@biit-solutions/wizardry-theme/login';

const appVersion: string = packageJson.version;

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.scss'],
    imports: [BiitProgressBarModule, BiitLoginModule]
})
export class LoginComponent implements OnInit {
  username: string;
  password: string;
  loginForm: UntypedFormGroup;
  appVersion: string;
  protected waiting: boolean = true;
  protected readonly BiitProgressBarType = BiitProgressBarType;

  protected readonly checkForNewVersion: boolean = this.environmentService.isCheckForNewVersion();


  constructor(private readonly router: Router, private readonly activatedRoute: ActivatedRoute, private readonly loginService: LoginService,
              private readonly formBuilder: UntypedFormBuilder, private readonly messageService: MessageService, private readonly loggerService: LoggerService,
              private readonly infoService: InfoService, private readonly translateService: TranslocoService, private readonly environmentService: EnvironmentService,
                private readonly userSessionService: UserSessionService, private readonly activityService: ActivityService, private readonly translocoService: TranslocoService) {
    this.appVersion = appVersion;
    this.loginForm = this.formBuilder.group({
      username: ['', Validators.email],
      password: ['', Validators.required]
    });
  }


  ngOnInit(): void {
    this.isLastVersion();
    this.managePathQueries();
    if (!this.userSessionService.isTokenExpired()) {
      void this.router.navigate([Constants.PATHS.TOURNAMENTS.ROOT]);
    } else {
      this.waiting = false;
      this.userSessionService.clearToken();
    }
  }

  isLastVersion(): void {
    if (this.checkForNewVersion) {
      //Get last version and compare with current one.
      this.infoService.getLatestVersion().subscribe((_version: string): void => {
        if (_version && this.appVersion !== _version) {
          const parameters: object = {currentVersion: this.appVersion, newVersion: _version};
          this.messageService.warningMessage(this.translateService.translate('newVersionAvailable', parameters));
        }
      })
    }
  }

  private managePathQueries(): void {
    this.activatedRoute.queryParams.subscribe(params => {
      const queryParams: { [key: string]: string | null } = {};
      if (params[Constants.PATHS.QUERY.LOGOUT] !== undefined) {
        this.loginService.logout();
        this.activityService.clear()
        this.translocoService.selectTranslate(Constants.PATHS.QUERY.LOGOUT, {}, {scope: 'wizardry-theme/utils'}).subscribe(msg => {
          this.messageService.infoMessage(msg);
        });
        queryParams[Constants.PATHS.QUERY.LOGOUT] = null;
      }
      void this.router.navigate([], {queryParams: queryParams, queryParamsHandling: 'merge'});
    });
  }

  login(login: BiitLogin): void {
    this.waiting = true;
    this.loginService.login(login.username, login.password).subscribe({
      next: (authenticatedUser: AuthenticatedUser): void => {
        this.loginService.setAuthenticatedUser(authenticatedUser, (): void => {});

        this.activityService.setRoles(authenticatedUser.roles);
        const returnUrl = this.activatedRoute.snapshot.queryParams["returnUrl"];
        if (returnUrl) {
          void this.router.navigate([returnUrl]);
        } else {
          void this.router.navigate([Constants.PATHS.TOURNAMENTS.ROOT]);
        }
        this.messageService.infoMessage("userLoggedInMessage");
        this.userSessionService.setUser(AuthenticatedUser.clone(authenticatedUser))
        localStorage.setItem('username', (this.loginForm.controls['username'].value));
      },
      error: (error): void => {
        if (error.status === 401) {
          this.loggerService.info(`Error logging: ` + error);
          this.messageService.errorMessage("deniedUserError");
        } else if (error.status === 423) {
          this.loggerService.info(`Blocked IP!: ` + error);
          this.messageService.warningMessage("blockedUserError");
        } else if (error.status === 400) {
          console.error(error);
        } else {
          console.error(error);
          this.messageService.errorMessage("backendError");
        }
      }
    }).add(() => this.waiting = false);
  }

  onResetPassword(email: string) {

  }
}
