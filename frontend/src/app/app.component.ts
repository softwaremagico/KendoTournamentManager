import {ChangeDetectionStrategy, Component} from '@angular/core';
import {LoginService} from "./services/login.service";
import {LoggedInService} from "./interceptors/logged-in.service";
import {UserSessionService} from "./services/user-session.service";
import {RbacService} from "./services/rbac/rbac.service";
import {RbacBasedComponent} from "./components/RbacBasedComponent";
import {ProjectModeChangedService} from "./services/notifications/project-mode-changed.service";
import {AvailableLangs, TranslocoService} from "@jsverse/transloco";
import {BiitIconService} from "@biit-solutions/wizardry-theme/icon";
import {completeIconSet} from "@biit-solutions/biit-icons-collection";
import {AuthenticatedUser} from "./models/authenticated-user";
import {ActivityService} from "./services/rbac/activity.service";
import {takeUntil} from "rxjs";
import { Router, RouterOutlet } from '@angular/router';
import { SnackbarComponent } from './components/snackbar/snackbar.component';
import { BiitCookiesConsentModule } from '@biit-solutions/wizardry-theme/info';
import { NavbarComponent } from './components/navigation/navbar/navbar.component';
import { WebSocketStatusComponent } from './components/websocket-status/websocket-status.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.scss'],
    imports: [SnackbarComponent, BiitCookiesConsentModule, RouterOutlet, NavbarComponent, WebSocketStatusComponent]
})
export class AppComponent extends RbacBasedComponent {
  selectedLanguage = 'en';
  loggedIn = false;
  selectedRow: string = '';
  hideMenu = false;

  constructor(public translocoService: TranslocoService, public loginService: LoginService, public loggedInService: LoggedInService,
              protected userSessionService: UserSessionService, rbacService: RbacService, biitIconService: BiitIconService,
               projectModeChangedService: ProjectModeChangedService,
               protected sessionService: UserSessionService, private readonly activityService: ActivityService,
               private readonly router: Router) {
    super(rbacService);
    this.setLanguage();
    this.applyStoredTheme();
    biitIconService.registerIcons(completeIconSet);
    this.loggedInService.isUserLoggedIn.pipe(takeUntil(this.destroySubject)).subscribe((value: boolean) => this.loggedIn = value);
    this.setPermissions();
    projectModeChangedService.isProjectMode.pipe(takeUntil(this.destroySubject)).subscribe((_mode: boolean): void => {
      this.hideMenu = _mode;
    });
  }

  get isRegistrationRoute(): boolean {
    return this.router.parseUrl(this.router.url).root.children['primary']?.segments[0]?.path === 'register';
  }

  private applyStoredTheme(): void {
    //The navbar is hidden on public pages, so apply the stored theme globally.
    if (this.userSessionService.getNightMode()) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
  }

  private setLanguage(): void {
    const clientLanguages: ReadonlyArray<string> = navigator.languages;
    const languages: AvailableLangs = this.translocoService.getAvailableLangs();
    const storedLanguage: string | undefined = this.userSessionService.getLanguage();
    if (storedLanguage) {
      this.translocoService.setActiveLang(storedLanguage);
      this.selectedLanguage = storedLanguage;
    } else {
      const availableLanguages: string[] = languages.map(available =>
        typeof available === 'string' ? available : available.id);
      const language: string | undefined = clientLanguages
        .flatMap(lang => [lang, lang.split('-')[0]])
        .map(lang => availableLanguages.find(available => available.toLowerCase() === lang.toLowerCase()))
        .find((lang): lang is string => lang !== undefined);
      if (language) {
        this.translocoService.setActiveLang(language);
        this.selectedLanguage = language;
      }
    }
  }

  toggleMenu(selectedRow: string): void {
    if (this.selectedRow === selectedRow) {
      this.selectedRow = '';
    } else {
      this.selectedRow = selectedRow;
    }
  }

  private setPermissions(): void {
    const user: AuthenticatedUser | undefined = this.userSessionService.getUser();
    if (!user) {
      return;
    }
    this.activityService.setRoles(user.roles);
  }
}
