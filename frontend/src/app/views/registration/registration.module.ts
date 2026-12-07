import {NgModule} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {TranslocoModule} from '@jsverse/transloco';
import {BiitButtonModule} from '@biit-solutions/wizardry-theme/button';
import {BiitPopupModule} from '@biit-solutions/wizardry-theme/popup';
import {
  BiitCheckboxModule,
  BiitDropdownModule,
  BiitInputTextModule,
  BiitRadioButtonModule
} from '@biit-solutions/wizardry-theme/inputs';

import {RegistrationComponent} from './registration.component';
import {RegistrationRoutingModule} from './registration-routing.module';

@NgModule({
    imports: [
    CommonModule,
    FormsModule,
    TranslocoModule,
    BiitButtonModule,
    BiitPopupModule,
    BiitCheckboxModule,
    BiitDropdownModule,
    BiitInputTextModule,
    BiitRadioButtonModule,
    RegistrationRoutingModule,
    RegistrationComponent
]
})
export class RegistrationModule {
}
