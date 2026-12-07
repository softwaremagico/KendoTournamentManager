import {ChangeDetectionStrategy, AfterViewInit, ChangeDetectorRef, Component} from '@angular/core';
import {ClubService} from '../../services/club.service';
import {Club} from '../../models/club';
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {RbacBasedComponent} from "../../components/RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import {combineLatest} from "rxjs";
import {DatatableColumn} from "../../models/datatable-column";
import {DatePipe} from "@angular/common";
import {SystemOverloadService} from "../../services/notifications/system-overload.service";
import {ErrorHandler} from "@biit-solutions/wizardry-theme/utils";
import {BiitSnackbarService, NotificationType} from "@biit-solutions/wizardry-theme/info";
import {CustomDatePipe} from "../../pipes/visualization/custom-date-pipe";
import {datePipeTransform, translatedLabels} from "../../utils/datatable-translations";
import { BiitDatatableModule } from '@biit-solutions/wizardry-theme/table';
import { BiitIconButtonModule, BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { MatDivider } from '@angular/material/list';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { ClubFormPopupComponent } from './club-form-popup/club-form-popup.component';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { CompetitorsRankingComponent } from '../../components/competitors-ranking/competitors-ranking.component';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';


@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-club-list',
    templateUrl: './club-list.component.html',
    styleUrls: ['./club-list.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '', alias: 't' }
        }, CustomDatePipe, DatePipe
    ],
    imports: [TranslocoDirective, BiitDatatableModule, BiitIconButtonModule, MatDivider, MatButton, MatIcon, ClubFormPopupComponent, BiitPopupModule, BiitButtonModule, CompetitorsRankingComponent, TranslocoPipe, HasPermissionPipe]
})
export class ClubListComponent extends RbacBasedComponent implements AfterViewInit {

  protected columns: DatatableColumn[] = [];
  protected pageSize: number = 10;
  protected pageSizes: number[] = [10, 25, 50, 100];

  protected loading: boolean = false;
  protected clubs: Club[];
  protected target: Club | null;
  protected confirmDelete: boolean = false;
  protected showRanking: boolean = false;

   constructor(private readonly clubService: ClubService,
               private readonly transloco: TranslocoService, rbacService: RbacService, private readonly _datePipe: DatePipe,
               private readonly systemOverloadService: SystemOverloadService, private readonly biitSnackbarService: BiitSnackbarService,
               private readonly cdr: ChangeDetectorRef) {
     super(rbacService);
   }

  datePipe() {
    return datePipeTransform(this._datePipe);
  }

  ngAfterViewInit() {
    translatedLabels(this.transloco, [
      'id', 'name', 'country', 'city', 'address', 'email', 'phone', 'web',
      'createdBy', 'createdAt', 'updatedBy', 'updatedAt'
    ]).subscribe(([id, name, country, city, address, email, phone, web, createdBy, createdAt, updatedBy, updatedAt]) => {
      this.columns = [
        new DatatableColumn(id, 'id', false, 80),
        new DatatableColumn(name, 'name'),
        new DatatableColumn(country, 'country'),
        new DatatableColumn(city, 'city'),
        new DatatableColumn(address, 'address', false),
        new DatatableColumn(email, 'email', false),
        new DatatableColumn(phone, 'phone', false),
        new DatatableColumn(web, 'web', false),
        new DatatableColumn(createdBy, 'createdBy', false),
        new DatatableColumn(createdAt, 'createdAt', false, undefined, undefined, this.datePipe()),
        new DatatableColumn(updatedBy, 'updatedBy', false),
        new DatatableColumn(updatedAt, 'updatedAt', false, undefined, undefined, this.datePipe())
      ];
      this.loadData();
    });
  }

   loadData(): void {
     this.loading = true;
     this.systemOverloadService.isTransactionalBusy.next(true);
     this.clubService.getAll().subscribe({
       next: (_clubs: Club[]): void => {
         this.clubs = _clubs.map(_club => Club.clone(_club));
         this.cdr.markForCheck();
       },
       error: error => ErrorHandler.notify(error, this.transloco as never, this.biitSnackbarService)
     }).add(() => {
       this.loading = false;
       this.systemOverloadService.isTransactionalBusy.next(false);
     });
   }

  addElement(): void {
    this.target = new Club();
  }

  editElement(club: Club): void {
    this.target = club;
  }

  deleteElements(clubs: Club[]): void {
    if (clubs) {
      combineLatest(clubs.map(club => this.clubService.delete(club))).subscribe({
        next: (): void => {
          this.loadData();
          this.transloco.selectTranslate('infoClubDeleted').subscribe(
            translation => {
              this.biitSnackbarService.showNotification(translation, NotificationType.SUCCESS);
            }
          );
          this.confirmDelete = false;
        },
        error: error => ErrorHandler.notify(error, this.transloco as never, this.biitSnackbarService)
      });
    }
  }

  getClubNames(clubs: Club[]): string {
    if (clubs) {
      return clubs.map(club => club.name).join(', ');
    }
    return "";
  }

  onSaved(club: Club) {
    //Saved already on the popup.
    this.biitSnackbarService.showNotification(this.transloco.translate('infoClubStored'), NotificationType.INFO);
    this.loadData();
    this.target = null;
  }
}
