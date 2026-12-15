import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { TournamentFormPopupComponent } from './tournament-form-popup.component';
import { UserSessionService } from '../../../services/user-session.service';
import { TranslocoService } from '@jsverse/transloco';
import { Tournament } from '../../../models/tournament';
import { AuthenticatedUser } from '../../../models/authenticated-user';
import { TournamentScore } from '../../../models/tournament-score.model';

describe('TournamentFormPopupComponent', () => {
    let component: TournamentFormPopupComponent;
    let sessionServiceSpy: MockedObject<UserSessionService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;

    const testUser: AuthenticatedUser = {
        id: 1,
        username: 'admin',
        name: 'Admin',
        lastname: 'User'
    } as AuthenticatedUser;

    const buildTournament = (): Tournament => {
        const t = new Tournament();
        t.id = 10;
        t.name = 'Test Tournament';
        t.tournamentScore = new TournamentScore();
        return t;
    };

    beforeEach(() => {
        sessionServiceSpy = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate"),
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;

        sessionServiceSpy.getUser.mockReturnValue(testUser);
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));

        component = new TournamentFormPopupComponent(sessionServiceSpy, translocoServiceSpy);
        component.tournament = buildTournament();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize EventEmitters on creation', () => {
        expect(component.closed).toBeTruthy();
        expect(component.saved).toBeTruthy();
        expect(component.errorEvent).toBeTruthy();
    });

    it('should load the logged user in ngOnInit', () => {
        component.ngOnInit();

        expect(sessionServiceSpy.getUser).toHaveBeenCalled();
        expect((component as any).loggedUser).toEqual(testUser);
    });

    it('should clone the tournament to originalTournament in ngOnInit', () => {
        component.ngOnInit();

        expect((component as any).originalTournament).toBeTruthy();
        expect((component as any).originalTournament.id).toBe(10);
        expect((component as any).originalTournament).not.toBe(component.tournament);
    });

    it('should preserve @Input() tournament property', () => {
        const tournament = buildTournament();
        component.tournament = tournament;

        expect(component.tournament).toEqual(tournament);
    });

    it('should initialize with empty errors map', () => {
        expect((component as any).errors.size).toBe(0);
    });
});
