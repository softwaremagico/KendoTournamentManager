import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {TranslocoService} from '@jsverse/transloco';
import {DatatableColumn} from '../../models/datatable-column';
import {RbacActivity} from '../../services/rbac/rbac.activity';
import {RbacService} from '../../services/rbac/rbac.service';
import {RegistrationReview, RegistrationReviewService, RegistrationReviewStatus} from '../../services/registration-review.service';

@Component({
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-registration-reviews',
  templateUrl: './registration-reviews.component.html'
})
export class RegistrationReviewsComponent implements OnInit {
  readonly activity = RbacActivity.EDIT_TOURNAMENT;
  status: RegistrationReviewStatus | 'ALL' = 'PENDING';
  reviews: RegistrationReview[] = [];
  columns: DatatableColumn[] = [];
  error = '';
  busy = false;
  readonly processedRow = (review: RegistrationReview): boolean => review.status !== 'PENDING';

  constructor(readonly rbac: RbacService, private readonly service: RegistrationReviewService,
              private readonly transloco: TranslocoService) {
  }

  ngOnInit(): void {
    if (!this.rbac.isAllowed(this.activity)) {
      return;
    }
    this.columns = [
      new DatatableColumn(this.transloco.translate('tournament'), 'tournamentName'),
      new DatatableColumn(this.transloco.translate('name'), 'participantName'),
      new DatatableColumn(this.transloco.translate('lastname'), 'participantLastname'),
      new DatatableColumn(this.transloco.translate('idCard'), 'idCard'),
      new DatatableColumn(this.transloco.translate('registrationEmail'), 'contactEmail'),
      new DatatableColumn(this.transloco.translate('registrationPhone'), 'contactPhone'),
      new DatatableColumn(this.transloco.translate('role'), 'roleLabel'),
      new DatatableColumn(this.transloco.translate('club'), 'clubName'),
      new DatatableColumn(this.transloco.translate('registrationReviewClubKind'), 'clubKind'),
      new DatatableColumn(this.transloco.translate('city'), 'newClubCity'),
      new DatatableColumn(this.transloco.translate('country'), 'newClubCountry'),
      new DatatableColumn(this.transloco.translate('team'), 'teamPreference'),
      new DatatableColumn(this.transloco.translate('registrationReviewTeamKind'), 'teamKind'),
      new DatatableColumn(this.transloco.translate('registrationReviewDate'), 'submittedAt'),
      new DatatableColumn(this.transloco.translate('registrationReviewStatus'), 'statusLabel'),
      new DatatableColumn(this.transloco.translate('registrationReviewProcessedBy'), 'processedBy'),
      new DatatableColumn(this.transloco.translate('registrationReviewProcessedAt'), 'processedAt')
    ];
    this.load();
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
