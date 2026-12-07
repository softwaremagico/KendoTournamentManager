import { enableProdMode, ErrorHandler, provideZoneChangeDetection, importProvidersFrom } from '@angular/core';
import { platformBrowser, BrowserModule, bootstrapApplication } from '@angular/platform-browser';


import {Environment} from './environments/environment';
import { LocalErrorHandler } from './app/interceptors/local-error-handler.service';
import { HTTP_INTERCEPTORS, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HeaderInterceptor } from './app/interceptors/header-interceptor';
import { HttpErrorInterceptor } from './app/interceptors/http-error-interceptor';
import { RxStompService } from './app/websockets/rx-stomp.service';
import { rxStompServiceFactory } from './app/websockets/rx-stomp-service-factory';
import { UserSessionService } from './app/services/user-session.service';
import { TRANSLOCO_CONFIG, translocoConfig, TRANSLOCO_LOADER, TRANSLOCO_MISSING_HANDLER, DefaultMissingHandler, TRANSLOCO_INTERCEPTOR, DefaultInterceptor, TRANSLOCO_TRANSPILER, DefaultTranspiler, TRANSLOCO_FALLBACK_STRATEGY, DefaultFallbackStrategy } from '@jsverse/transloco';
import { TranslocoHttpLoader } from './app/transloco-http.loader';
import { RedirectGuard } from './app/components/navigation/redirect-guard/redirect.guard';
import { BiitDropdownModule, BiitInputTextModule, BiitToggleModule } from '@biit-solutions/wizardry-theme/inputs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSliderModule } from '@angular/material/slider';
import { AppRoutingModule } from './app/app-routing.module';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatMenuModule } from '@angular/material/menu';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatDialogModule } from '@angular/material/dialog';
import { MatSortModule } from '@angular/material/sort';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatCardModule } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { IconModule } from './app/components/icons';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { WebcamModule } from 'ngx-webcam';
import { NgApexchartsModule } from 'ng-apexcharts';
import { TournamentListModule } from './app/views/tournament-list/tournament-list.module';
import { ParticipantListModule } from './app/views/participant-list/participant-list.module';
import { BiitButtonModule, BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';
import { BiitProgressBarModule, BiitSnackbarModule, BiitCookiesConsentModule } from '@biit-solutions/wizardry-theme/info';
import { TranslocoRootModule } from '@biit-solutions/wizardry-theme/i18n';
import { BiitDatatableModule } from '@biit-solutions/wizardry-theme/table';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { BiitIconModule } from '@biit-solutions/wizardry-theme/icon';
import { registerLocaleData } from '@angular/common';
import { AppComponent } from './app/app.component';

import localeFR from "@angular/common/locales/fr";
import localeNL from "@angular/common/locales/nds-NL";
import localeDE from "@angular/common/locales/de";
import localeCAT from "@angular/common/locales/ca-ES-valencia";
import localeIT from "@angular/common/locales/it";
import localeES from "@angular/common/locales/es";
registerLocaleData(localeES, "es");
registerLocaleData(localeIT, "it");
registerLocaleData(localeCAT, "ca");
registerLocaleData(localeDE, "de");
registerLocaleData(localeNL, "nl");
registerLocaleData(localeFR, "fr");



if (Environment.production) {
  enableProdMode();
}

bootstrapApplication(AppComponent, {
    providers: [
        importProvidersFrom(BiitDropdownModule, BrowserModule, MatToolbarModule, MatSidenavModule, MatListModule, MatButtonModule, MatIconModule, MatSliderModule, AppRoutingModule, MatTableModule, MatPaginatorModule, MatMenuModule, FormsModule, ReactiveFormsModule, MatFormFieldModule, MatDialogModule, MatSortModule, MatInputModule, MatSelectModule, MatSnackBarModule, MatCardModule, MatExpansionModule, MatCheckboxModule, MatAutocompleteModule, DragDropModule, IconModule, MatTabsModule, MatProgressSpinnerModule, MatTooltipModule, MatSlideToggleModule, WebcamModule, NgApexchartsModule, TournamentListModule, ParticipantListModule, BiitButtonModule, BiitProgressBarModule, BiitSnackbarModule, TranslocoRootModule, BiitCookiesConsentModule, BiitDatatableModule, BiitIconButtonModule, BiitPopupModule, BiitInputTextModule, BiitToggleModule, BiitIconModule),
        {
            provide: ErrorHandler,
            useClass: LocalErrorHandler
        },
        {
            provide: HTTP_INTERCEPTORS,
            useClass: HeaderInterceptor,
            multi: true
        }, {
            provide: HTTP_INTERCEPTORS,
            useClass: HttpErrorInterceptor,
            multi: true
        }, {
            provide: RxStompService,
            useFactory: rxStompServiceFactory,
            deps: [UserSessionService],
        },
        {
            provide: TRANSLOCO_CONFIG,
            useValue: translocoConfig({
                availableLangs: ['en', 'es', 'nl', 'de', 'it', 'ca', 'fr'],
                defaultLang: 'en',
                fallbackLang: 'en',
                reRenderOnLangChange: true,
                prodMode: Environment.production,
                missingHandler: { useFallbackTranslation: true }
            })
        },
        { provide: TRANSLOCO_LOADER, useClass: TranslocoHttpLoader },
        { provide: TRANSLOCO_MISSING_HANDLER, useClass: DefaultMissingHandler },
        { provide: TRANSLOCO_INTERCEPTOR, useClass: DefaultInterceptor },
        { provide: TRANSLOCO_TRANSPILER, useClass: DefaultTranspiler },
        { provide: TRANSLOCO_FALLBACK_STRATEGY, useClass: DefaultFallbackStrategy },
        RedirectGuard,
        provideZoneChangeDetection(),
        provideHttpClient(withInterceptorsFromDi())
    ]
})
  .catch(err => console.error(err));
