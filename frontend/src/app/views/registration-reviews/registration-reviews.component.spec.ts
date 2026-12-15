import type { MockedObject } from "vitest";
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslocoService } from '@jsverse/transloco';
import { RegistrationReviewsComponent } from './registration-reviews.component';
import { RegistrationReview, RegistrationReviewService } from '../../services/registration-review.service';
import { RbacService } from '../../services/rbac/rbac.service';

describe('RegistrationReviewsComponent', () => {
    let component: RegistrationReviewsComponent;
    let reviews: MockedObject<RegistrationReviewService>;
    let rbac: MockedObject<RbacService>;

    const pending: RegistrationReview = {
        id: 3, tournamentName: 'Cup', idCard: '123', participantName: 'Ada', participantLastname: 'Example',
        clubName: 'Club', requestedRole: 'COMPETITOR', status: 'PENDING', submittedAt: '2026-11-30'
    };

    beforeEach(() => {
        reviews = {
            list: vi.fn().mockName("RegistrationReviewService.list"),
            decide: vi.fn().mockName("RegistrationReviewService.decide")
        } as unknown as MockedObject<RegistrationReviewService>;
        rbac = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        const translation = {
            translate: vi.fn().mockName("TranslocoService.translate"),
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
        };
        translation.translate.mockImplementation((key: string) => key);
        translation.selectTranslate.mockImplementation((key: string) => of(key));
        rbac.isAllowed.mockReturnValue(true);
        reviews.list.mockReturnValue(of([pending]));
        component = new RegistrationReviewsComponent(rbac, reviews, translation as unknown as TranslocoService);
    });

    it('loads pending requests by default and allows viewing the history', () => {
        component.ngOnInit();
        expect(reviews.list).toHaveBeenCalledWith('PENDING');
        expect(component.reviews[0].id).toBe(pending.id);
        component.status = 'ALL';
        component.load();
        expect(reviews.list).toHaveBeenCalledWith(undefined);
    });

    it('shows the main columns in order and hides the remaining columns by default', () => {
        component.ngOnInit();
        expect(component.columns.filter(column => column.visible).map(column => column.prop))
            .toEqual(['participantName', 'participantLastname', 'clubName', 'roleLabel', 'teamPreference', 'tournamentName', 'statusLabel']);
        expect(component.columns.filter(column => !column.visible).map(column => column.prop))
            .toEqual(['idCard', 'contactEmail', 'contactPhone', 'clubKind', 'newClubCity',
            'newClubCountry', 'teamKind', 'submittedAt', 'processedBy', 'processedAt']);
        expect(component.columns.findIndex(column => column.prop === 'statusLabel'))
            .toBe(component.columns.findIndex(column => column.prop === 'tournamentName') + 1);
    });

    it('only lets pending requests be processed and reloads after approval', () => {
        reviews.decide.mockReturnValue(of(undefined));
        component.decide(pending, 'approve');
        expect(reviews.decide).toHaveBeenCalledTimes(1);
        expect(reviews.decide).toHaveBeenCalledWith(3, 'approve');
        expect(reviews.list).toHaveBeenCalledWith('PENDING');
        expect(component.processedRow({ ...pending, status: 'APPROVED' })).toBe(true);
        component.decide({ ...pending, status: 'REJECTED' }, 'approve');
        expect(reviews.decide).toHaveBeenCalledTimes(1);
    });

    it('shows an error if a decision fails', () => {
        reviews.decide.mockReturnValue(throwError(() => new Error('failure')));
        component.decide(pending, 'reject');
        expect(component.error).toBe('registrationReviewDecisionError');
        expect(component.busy).toBe(false);
    });

    it('explains when the requested team is full at approval time', () => {
        reviews.decide.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409, error: { code: 'registration_team_full' }
        })));
        component.decide(pending, 'approve');
        expect(component.error).toBe('registrationSelectedTeamFull');
    });

    it('does not load requests without editor permission', () => {
        rbac.isAllowed.mockReturnValue(false);
        component.ngOnInit();
        expect(reviews.list).not.toHaveBeenCalled();
    });
});
