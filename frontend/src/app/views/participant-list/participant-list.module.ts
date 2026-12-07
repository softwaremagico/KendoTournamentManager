import {NgModule} from '@angular/core';
import {CommonModule} from "@angular/common";
import {MatIconModule} from "@angular/material/icon";
import {TranslocoModule} from "@jsverse/transloco";


import {ParticipantListComponent} from "./participant-list.component";
import {ParticipantRoutingModule} from "./participant-routing.module";
import {HasPermissionPipe} from "../../pipes/has-permission.pipe";
import {BiitDatatableModule} from "@biit-solutions/wizardry-theme/table";
import {BiitButtonModule, BiitIconButtonModule} from "@biit-solutions/wizardry-theme/button";
import {MatDividerModule} from "@angular/material/divider";


import {BiitPopupModule} from "@biit-solutions/wizardry-theme/popup";



import {MatButtonModule} from "@angular/material/button";

@NgModule({
    exports: [ParticipantListComponent],
    imports: [
    ParticipantRoutingModule,
    CommonModule,
    MatIconModule,
    TranslocoModule,
    MatButtonModule,
    HasPermissionPipe,
    BiitDatatableModule,
    BiitIconButtonModule,
    MatDividerModule,
    BiitButtonModule,
    BiitPopupModule,
    ParticipantListComponent
]
})
export class ParticipantListModule {
}
