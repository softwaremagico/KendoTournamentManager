import {Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable} from 'rxjs';
import {EnvironmentService} from '../environment.service';

export type RegistrationReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface RegistrationReview {
  id: number;
  tournamentName: string;
  idCard: string;
  participantName: string;
  participantLastname: string;
  clubName: string;
  proposedClub?: boolean;
  clubKind?: string;
  newClubCity?: string;
  newClubCountry?: string;
  requestedRole: string;
  roleLabel?: string;
  teamPreference?: string;
  existingTeam?: boolean;
  teamKind?: string;
  contactEmail?: string;
  contactPhone?: string;
  status: RegistrationReviewStatus;
  statusLabel?: string;
  submittedAt: string;
  processedAt?: string;
  processedBy?: string;
}

@Injectable({providedIn: 'root'})
export class RegistrationReviewService {
  private readonly url = this.environmentService.getBackendUrl() + '/registration-reviews';

  constructor(private readonly http: HttpClient, private readonly environmentService: EnvironmentService) {
  }

  list(status?: RegistrationReviewStatus): Observable<RegistrationReview[]> {
    return this.http.get<RegistrationReview[]>(this.url, {params: status ? {status} : {}});
  }

  decide(id: number, decision: 'approve' | 'reject'): Observable<void> {
    return this.http.post<void>(`${this.url}/${id}/${decision}`, null);
  }
}
