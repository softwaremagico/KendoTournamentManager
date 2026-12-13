import {ChangeDetectionStrategy, Component, OnDestroy, OnInit} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import { TranslocoService, TranslocoDirective } from '@jsverse/transloco';
import {combineLatest, Subscription} from 'rxjs';
import {DatatableColumn} from '../../models/datatable-column';
import {RbacActivity} from '../../services/rbac/rbac.activity';
import {RbacService} from '../../services/rbac/rbac.service';
import {RegistrationReview, RegistrationReviewService, RegistrationReviewStatus} from '../../services/registration-review.service';
import { BiitDatatableModule } from '@biit-solutions/wizardry-theme/table';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';
import { BiitDropdownModule } from '@biit-solutions/wizardry-theme/inputs';
import { FormsModule } from '@angular/forms';
import { DropdownInterfacePipe } from '../../pipes/dropdown-interface-pipe/dropdown-interface.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-registration-reviews',
    templateUrl: './registration-reviews.component.html',
    styleUrls: ['../tournament-list/tournament-list.component.scss', './registration-reviews.component.scss'],
    imports: [TranslocoDirective, BiitDatatableModule, MatButton, MatIcon, BiitIconButtonModule, BiitDropdownModule, FormsModule, DropdownInterfacePipe]
})
export class RegistrationReviewsComponent implements OnInit, OnDestroy {
  readonly activity = RbacActivity.EDIT_TOURNAMENT;
  status: RegistrationReviewStatus | 'ALL' = 'PENDING';
  reviews: RegistrationReview[] = [];
  columns: DatatableColumn[] = [];
  error = '';
  busy = false;
  private translations?: Subscription;
  readonly processedRow = (review: RegistrationReview): boolean => review.status !== 'PENDING';

  constructor(readonly rbac: RbacService, private readonly service: RegistrationReviewService,
              private readonly transloco: TranslocoService) {
  }

  ngOnInit(): void {
    if (!this.rbac.isAllowed(this.activity)) {
      return;
    }
    this.columns = [
      new DatatableColumn(this.transloco.translate('name'), 'participantName'),
      new DatatableColumn(this.transloco.translate('lastname'), 'participantLastname'),
      new DatatableColumn(this.transloco.translate('club'), 'clubName'),
      new DatatableColumn(this.transloco.translate('roles'), 'roleLabel'),
      new DatatableColumn(this.transloco.translate('team'), 'teamPreference'),
      new DatatableColumn(this.transloco.translate('tournament'), 'tournamentName'),
      new DatatableColumn(this.transloco.translate('registrationReviewStatus'), 'statusLabel'),
      new DatatableColumn(this.transloco.translate('idCard'), 'idCard', false),
      new DatatableColumn(this.transloco.translate('registrationEmail'), 'contactEmail', false),
      new DatatableColumn(this.transloco.translate('registrationPhone'), 'contactPhone', false),
      new DatatableColumn(this.transloco.translate('registrationReviewClubKind'), 'clubKind', false),
      new DatatableColumn(this.transloco.translate('city'), 'newClubCity', false),
      new DatatableColumn(this.transloco.translate('country'), 'newClubCountry', false),
      new DatatableColumn(this.transloco.translate('registrationReviewTeamKind'), 'teamKind', false),
      new DatatableColumn(this.transloco.translate('registrationReviewDate'), 'submittedAt', false),
      new DatatableColumn(this.transloco.translate('registrationReviewProcessedBy'), 'processedBy', false),
      new DatatableColumn(this.transloco.translate('registrationReviewProcessedAt'), 'processedAt', false)
    ];
    const keys = ['name', 'lastname', 'club', 'role', 'team', 'tournament', 'registrationReviewStatus', 'idCard',
      'registrationEmail', 'registrationPhone', 'registrationReviewClubKind', 'city', 'country',
      'registrationReviewTeamKind', 'registrationReviewDate', 'registrationReviewProcessedBy', 'registrationReviewProcessedAt'];
    this.translations = combineLatest(keys.map(key => this.transloco.selectTranslate(key))).subscribe(labels => {
      this.columns = this.columns.map((column, index) => {
        column.name = labels[index];
        return column;
      });
    });
    this.load();
  }

  ngOnDestroy(): void {
    this.translations?.unsubscribe();
  }

  load(): void {
    this.error = '';
    this.service.list(this.status === 'ALL' ? undefined : this.status).subscribe({
      next: reviews => this.reviews = reviews.map(review => ({
        ...review,
        roleLabel: this.transloco.translate(review.requestedRole.toLowerCase()),
        statusLabel: this.transloco.translate({
          PENDING: 'registrationReviewPending',
          APPROVED: 'registrationReviewApproved',
          REJECTED: 'registrationReviewRejected'
        }[review.status]),
        clubKind: this.transloco.translate(review.proposedClub ? 'registrationReviewProposed' : 'registrationReviewExisting'),
        teamKind: this.teamKind(review)
      })),
      error: () => this.error = 'registrationReviewLoadError'
    });
  }

  private teamKind(review: RegistrationReview): string {
    if (!review.teamPreference) {
      return '';
    }
    return this.transloco.translate(review.existingTeam ? 'registrationReviewExisting' : 'registrationReviewProposed');
  }

  decide(review: RegistrationReview, decision: 'approve' | 'reject'): void {
    if (this.busy || review.status !== 'PENDING') {
      return;
    }
    this.busy = true;
    this.error = '';
    this.service.decide(review.id, decision).subscribe({
      next: () => {
        this.busy = false;
        this.load();
      },
      error: error => {
        this.busy = false;
        this.error = error instanceof HttpErrorResponse && error.status === 409
          && error.error?.code === 'registration_team_full' ? 'registrationSelectedTeamFull' : 'registrationReviewDecisionError';
      }
    });
  }
}
