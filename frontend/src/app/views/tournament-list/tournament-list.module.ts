import {NgModule} from '@angular/core';
import {TournamentListComponent} from "./tournament-list.component";
import {CommonModule, DatePipe} from "@angular/common";
import {TournamentRoutingModule} from "./tournament-routing.module";
import {MatIconModule} from "@angular/material/icon";
import {TranslocoModule} from '@jsverse/transloco';


import {BiitDatatableModule} from "@biit-solutions/wizardry-theme/table";
import {HasPermissionPipe} from "../../pipes/has-permission.pipe";
import {BiitButtonModule, BiitIconButtonModule} from "@biit-solutions/wizardry-theme/button";
import {MatDividerModule} from "@angular/material/divider";


import {BiitPopupModule} from "@biit-solutions/wizardry-theme/popup";


import {BiitProgressBarModule} from "@biit-solutions/wizardry-theme/info";



import {MatButtonModule} from "@angular/material/button";

@NgModule({
    exports: [TournamentListComponent],
    imports: [
    TournamentRoutingModule,
    CommonModule,
    MatIconModule,
    TranslocoModule,
    MatButtonModule,
    BiitDatatableModule,
    HasPermissionPipe,
    BiitIconButtonModule,
    BiitButtonModule,
    MatDividerModule,
    BiitPopupModule,
    BiitProgressBarModule,
    TournamentListComponent
],
    providers: [
        DatePipe
    ]
})
export class TournamentListModule {
}
