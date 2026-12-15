import type { MockedObject } from "vitest";
import { of, throwError } from 'rxjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { TournamentFormComponent } from './tournament-form.component';
import { RbacService } from '../../services/rbac/rbac.service';
import { TranslocoService } from '@jsverse/transloco';
import { TournamentService } from '../../services/tournament.service';
import { FightService } from '../../services/fight.service';
import { Tournament } from '../../models/tournament';
import { TournamentScore } from '../../models/tournament-score.model';
import { TournamentType } from '../../models/tournament-type';
import { TournamentFormValidationFields } from './tournament-form-validation-fields';

describe('TournamentFormComponent', () => {
    let component: TournamentFormComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let tournamentServiceSpy: MockedObject<TournamentService>;
    let fightServiceSpy: MockedObject<FightService>;
    let extraPropertiesFormSpy: MockedObject<{
        saveProperties: (tournament: Tournament) => any;
    }>;

    const buildTournament = (id?: number): Tournament => {
        const t = new Tournament();
        t.id = id;
        t.name = 'Summer Cup';
        t.type = TournamentType.LEAGUE;
        t.shiaijos = 2;
        t.teamSize = 3;
        t.fightSize = 2;
        t.duelsDuration = 180;
        t.tournamentScore = new TournamentScore();
        return t;
    };

    beforeEach(() => {
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate"),
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        tournamentServiceSpy = {
            add: vi.fn().mockName("TournamentService.add"),
            update: vi.fn().mockName("TournamentService.update")
        } as unknown as MockedObject<TournamentService>;
        fightServiceSpy = {
            getFromTournament: vi.fn().mockName("FightService.getFromTournament")
        } as unknown as MockedObject<FightService>;
        extraPropertiesFormSpy = {
            saveProperties: vi.fn().mockName("TournamentExtraPropertiesFormComponent.saveProperties")
        } as unknown as MockedObject<{
        saveProperties: (tournament: Tournament) => any;
    }>;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));
        translocoServiceSpy.translate.mockReturnValue('translated');
        fightServiceSpy.getFromTournament.mockReturnValue(of([]));
        extraPropertiesFormSpy.saveProperties.mockReturnValue(of(undefined));

        component = new TournamentFormComponent(rbacServiceSpy, translocoServiceSpy, biitSnackbarServiceSpy, tournamentServiceSpy, fightServiceSpy);

        component.tournament = buildTournament(1);
        (component as any).extraPropertiesForm = extraPropertiesFormSpy;
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize translated lists on ngOnInit', () => {
        component.ngOnInit();

        expect((component as any).translatedTypes.length).toBeGreaterThan(0);
        expect((component as any).translatedScores.length).toBeGreaterThan(0);
        expect((component as any).translatedDuration).toHaveLength(13);
    });

    it('should check if tournament started on ngOnInit for existing tournament', () => {
        fightServiceSpy.getFromTournament.mockReturnValue(of([{} as any]));

        component.ngOnInit();

        expect(fightServiceSpy.getFromTournament).toHaveBeenCalledWith(component.tournament);
        expect(component.tournamentWithTeams).toBe(true);
    });

    it('should set tournamentWithTeams to false for new tournament', () => {
        component.tournament = buildTournament(undefined);

        component.ngOnInit();

        expect(component.tournamentWithTeams).toBe(false);
    });

    it('should return minutes and seconds correctly', () => {
        expect(component.getMinutes(185)).toBe(3);
        expect(component.getSeconds(185)).toBe(5);
    });

    it('should validate successfully with valid tournament', () => {
        const valid = (component as any).validate();

        expect(valid).toBe(true);
        expect((component as any).errors.size).toBe(0);
    });

    it('should fail validation when name is empty', () => {
        component.tournament.name = '';

        const valid = (component as any).validate();

        expect(valid).toBe(false);
        expect((component as any).errors.has(TournamentFormValidationFields.NAME_ERRORS)).toBe(true);
    });

    it('should fail validation when shiaijos is out of range', () => {
        component.tournament.shiaijos = 11;

        const valid = (component as any).validate();

        expect(valid).toBe(false);
        expect((component as any).errors.has(TournamentFormValidationFields.SHIAIJO_ERRORS)).toBe(true);
    });

    it('should fail validation when teamSize is smaller than fightSize', () => {
        component.tournament.teamSize = 1;
        component.tournament.fightSize = 2;

        const valid = (component as any).validate();

        expect(valid).toBe(false);
        expect((component as any).errors.get(TournamentFormValidationFields.TEAM_ERRORS)).toBe('translated');
        expect((component as any).errors.get(TournamentFormValidationFields.FIGHT_ERRORS)).toBe('translated');
    });

    it('should call update on save for existing tournament', () => {
        tournamentServiceSpy.update.mockReturnValue(of(component.tournament));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        component.onSave();

        expect(tournamentServiceSpy.update).toHaveBeenCalledWith(component.tournament);
        expect(extraPropertiesFormSpy.saveProperties).toHaveBeenCalledWith(component.tournament);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should call add on save for new tournament', () => {
        component.tournament = buildTournament(undefined);
        const savedTournament = buildTournament(2);
        tournamentServiceSpy.add.mockReturnValue(of(savedTournament));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        component.onSave();

        expect(tournamentServiceSpy.add).toHaveBeenCalledWith(component.tournament);
        expect(component.tournament.id).toBe(2);
        expect(extraPropertiesFormSpy.saveProperties).toHaveBeenCalledWith(savedTournament);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should save tournament properties only after the tournament has been saved', () => {
        const calls: string[] = [];
        const savedTournament = buildTournament(2);
        tournamentServiceSpy.add.mockImplementation(tournament => {
            calls.push('tournament');
            return of(savedTournament);
        });
        extraPropertiesFormSpy.saveProperties.mockImplementation(() => {
            calls.push('properties');
            return of(undefined);
        });
        component.tournament = buildTournament(undefined);

        component.onSave();

        expect(calls).toEqual(['tournament', 'properties']);
    });

    it('should not save tournament properties if saving the tournament fails', () => {
        tournamentServiceSpy.add.mockReturnValue(throwError(() => new Error('save failed')));
        component.tournament = buildTournament(undefined);

        component.onSave();

        expect(extraPropertiesFormSpy.saveProperties).not.toHaveBeenCalled();
    });

    it('should retain the created tournament id if saving its properties fails', () => {
        const savedTournament = buildTournament(42);
        component.tournament = buildTournament(undefined);
        tournamentServiceSpy.add.mockReturnValue(of(savedTournament));
        extraPropertiesFormSpy.saveProperties.mockReturnValue(throwError(() => new Error('property save failed')));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        component.onSave();

        expect(component.tournament.id).toBe(42);
        expect(component.saved.emit).not.toHaveBeenCalled();
        tournamentServiceSpy.update.mockReturnValue(of(component.tournament));
        extraPropertiesFormSpy.saveProperties.mockReturnValue(of(undefined));
        component.onSave();

        expect(tournamentServiceSpy.add).toHaveBeenCalledTimes(1);
        expect(tournamentServiceSpy.update).toHaveBeenCalledWith(component.tournament);
    });

    it('should show warning and stop save when validation fails', () => {
        component.tournament.name = '';

        component.onSave();

        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated', NotificationType.WARNING);
        expect(tournamentServiceSpy.add).not.toHaveBeenCalled();
        expect(tournamentServiceSpy.update).not.toHaveBeenCalled();
    });
});
