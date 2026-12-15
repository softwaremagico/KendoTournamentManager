import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { TournamentCustomScoresFormComponent } from './tournament-custom-scores-form.component';
import { RbacService } from '../../services/rbac/rbac.service';
import { TranslocoService } from '@jsverse/transloco';
import { Tournament } from '../../models/tournament';
import { TournamentScore } from '../../models/tournament-score.model';

describe('TournamentCustomScoresFormComponent', () => {
    let component: TournamentCustomScoresFormComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;

    const buildTournament = (): Tournament => {
        const tournament = new Tournament();
        tournament.id = 1;
        tournament.name = 'Test Tournament';
        tournament.tournamentScore = new TournamentScore();
        return tournament;
    };

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate"),
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
        } as unknown as MockedObject<TranslocoService>;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        translocoServiceSpy.translate.mockReturnValue('translated');
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));

        component = new TournamentCustomScoresFormComponent(rbacServiceSpy, translocoServiceSpy);
        component.tournament = buildTournament();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should keep tournament input value', () => {
        const tournament = buildTournament();
        component.tournament = tournament;

        expect(component.tournament).toBe(tournament);
    });

    it('should initialize output emitter', () => {
        expect(component.closed).toBeTruthy();
    });

    it('should emit onClosed when requested', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.closed.emit();

        expect(component.closed.emit).toHaveBeenCalled();
    });

    it('should expose TournamentFormValidationFields reference', () => {
        expect((component as any).TournamentFormValidationFields).toBeTruthy();
    });

    it('should expose Type reference', () => {
        expect((component as any).Type).toBeTruthy();
    });
});
