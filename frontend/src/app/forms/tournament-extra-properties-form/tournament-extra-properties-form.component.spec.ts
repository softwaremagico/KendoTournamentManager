import type { MockedObject } from "vitest";
import { of, Subject } from 'rxjs';
import { TournamentExtraPropertiesFormComponent } from './tournament-extra-properties-form.component';
import { RbacService } from '../../services/rbac/rbac.service';
import { TranslocoService } from '@jsverse/transloco';
import { TournamentExtendedPropertiesService } from '../../services/tournament-extended-properties.service';
import { MessageService } from '../../services/message.service';
import { Tournament } from '../../models/tournament';
import { TournamentScore } from '../../models/tournament-score.model';
import { TournamentType } from '../../models/tournament-type';
import { TournamentExtraPropertyKey } from '../../models/tournament-extra-property-key';
import { DrawResolution } from '../../models/draw-resolution';
import { LeagueFightsOrder } from '../../models/league-fights-order';
import { SwissTieBreakRule } from '../../models/swiss-tie-break-rule';

describe('TournamentExtraPropertiesFormComponent', () => {
    let component: TournamentExtraPropertiesFormComponent;
    let rbacServiceSpy: MockedObject<RbacService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;
    let tournamentExtendedPropertiesServiceSpy: MockedObject<TournamentExtendedPropertiesService>;
    let messageServiceSpy: MockedObject<MessageService>;

    const buildTournament = (type: TournamentType = TournamentType.CHAMPIONSHIP): Tournament => {
        const t = new Tournament();
        t.id = 1;
        t.name = 'Test Tournament';
        t.type = type;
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
        tournamentExtendedPropertiesServiceSpy = {
            getByTournament: vi.fn().mockName("TournamentExtendedPropertiesService.getByTournament"),
            getLatest: vi.fn().mockName("TournamentExtendedPropertiesService.getLatest"),
            update: vi.fn().mockName("TournamentExtendedPropertiesService.update")
        } as unknown as MockedObject<TournamentExtendedPropertiesService>;
        messageServiceSpy = {
            infoMessage: vi.fn().mockName("MessageService.infoMessage"),
            errorMessage: vi.fn().mockName("MessageService.errorMessage")
        } as unknown as MockedObject<MessageService>;

        rbacServiceSpy.isAllowed.mockReturnValue(true);
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated'));
        translocoServiceSpy.translate.mockReturnValue('translated hint');
        tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([]));
        tournamentExtendedPropertiesServiceSpy.getLatest.mockReturnValue(of([]));
        tournamentExtendedPropertiesServiceSpy.update.mockReturnValue(of({}) as any);

        component = new TournamentExtraPropertiesFormComponent(rbacServiceSpy, translocoServiceSpy, tournamentExtendedPropertiesServiceSpy, messageServiceSpy);

        component.tournament = buildTournament();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should set default properties in constructor', () => {
        expect(component.areFightsMaximized).toBe(false);
        expect(component.selectedDrawResolution).toBe(DrawResolution.BOTH_ELIMINATED);
        expect(component.firstInFirstOut).toBe(true);
        expect(component.avoidDuplicatedFights).toBe(true);
        expect(component.resolveOddFightsAsap).toBe(true);
        expect(component.challengeDistance).toBe(3);
    });

    it('should initialize senbatsu challenge distance values in constructor', () => {
        expect((component as any).senbatsuChallengeDistance).toHaveLength(4);
        expect((component as any).senbatsuChallengeDistance[0].value).toBe('2');
    });

    it('should initialize draw resolution translated values in constructor', () => {
        expect((component as any).drawResolutionValues).toHaveLength(3);
    });

    it('should set capability flags in ngOnInit based on tournament type', () => {
        component.tournament = buildTournament(TournamentType.CHAMPIONSHIP);

        component.ngOnInit();

        expect(component.canMaximizeFights).toBe(true);
        expect(component.needsFifoWinner).toBe(true);
        expect(component.canResolveOddFightsAsap).toBe(true);
        expect(component.canAvoidDuplicatedFights).toBe(false);
    });

    it('should set senbatsu flags correctly in ngOnInit', () => {
        component.tournament = buildTournament(TournamentType.SENBATSU);

        component.ngOnInit();

        expect(component.canSelectChallengeDistance).toBe(true);
        expect(component.needsDrawResolution).toBe(false);
    });

    it('should load persisted properties in ngOnInit', () => {
        tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([
            { propertyKey: TournamentExtraPropertyKey.KING_DRAW_RESOLUTION, propertyValue: DrawResolution.NEWEST_ELIMINATED } as any,
            { propertyKey: TournamentExtraPropertyKey.MAXIMIZE_FIGHTS, propertyValue: 'true' } as any,
            { propertyKey: TournamentExtraPropertyKey.LEAGUE_FIGHTS_ORDER_GENERATION, propertyValue: LeagueFightsOrder.LIFO } as any,
            { propertyKey: TournamentExtraPropertyKey.AVOID_DUPLICATES, propertyValue: 'false' } as any,
            { propertyKey: TournamentExtraPropertyKey.ODD_FIGHTS_RESOLVED_ASAP, propertyValue: 'false' } as any,
            { propertyKey: TournamentExtraPropertyKey.SENBATSU_CHALLENGE_DISTANCE, propertyValue: '4' } as any
        ]));

        component.ngOnInit();

        expect(component.selectedDrawResolution).toBe(DrawResolution.NEWEST_ELIMINATED);
        expect(component.areFightsMaximized).toBe(true);
        expect(component.firstInFirstOut).toBe(false);
        expect(component.avoidDuplicatedFights).toBe(false);
        expect(component.resolveOddFightsAsap).toBe(false);
        expect(component.challengeDistance).toBe(4);
        expect(component.propertiesLoaded).toBe(true);
    });

    it('should wait for existing tournament properties to load before allowing a save', () => {
        const properties = new Subject<any[]>();
        tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(properties);

        component.ngOnInit();

        expect(component.propertiesLoaded).toBe(false);
        properties.next([]);
        expect(component.propertiesLoaded).toBe(true);
        properties.complete();
    });

    it('should wait for inherited properties before allowing a new tournament to be saved', () => {
        component.tournament = buildTournament();
        component.tournament.id = undefined;
        const properties = new Subject<any[]>();
        tournamentExtendedPropertiesServiceSpy.getLatest.mockReturnValue(properties);

        component.ngOnInit();

        expect(component.propertiesLoaded).toBe(false);
        expect(tournamentExtendedPropertiesServiceSpy.getByTournament).not.toHaveBeenCalled();
        properties.next([]);
        expect(component.propertiesLoaded).toBe(true);
        properties.complete();
    });

    it('should use default challengeDistance when persisted value is not a number', () => {
        tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([
            { propertyKey: TournamentExtraPropertyKey.SENBATSU_CHALLENGE_DISTANCE, propertyValue: 'NaN' } as any
        ]));

        component.ngOnInit();

        expect(component.challengeDistance).toBe(3);
    });

    it('should update visible property groups immediately when the tournament type changes', () => {
        component.tournament = buildTournament(TournamentType.CHAMPIONSHIP);
        expect(component.canMaximizeFights).toBe(true);
        expect(component.canConfigureSwiss).toBe(false);

        component.tournament.type = TournamentType.SWISS;

        expect(component.canMaximizeFights).toBe(false);
        expect(component.canConfigureSwiss).toBe(true);
    });

    it('should save league fights order as FIFO or LIFO with the main form', () => {
        component.tournament = buildTournament(TournamentType.LEAGUE);
        component.firstInFirstOut = true;
        component.saveProperties(component.tournament).subscribe();
        expect(vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.lastCall![0].propertyValue)
            .toBe(LeagueFightsOrder.FIFO);

        tournamentExtendedPropertiesServiceSpy.update.mockClear();
        component.firstInFirstOut = false;
        component.saveProperties(component.tournament).subscribe();
        expect(vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.lastCall![0].propertyValue)
            .toBe(LeagueFightsOrder.LIFO);
    });

    it('should save properties for the active tournament type only', () => {
        component.tournament = buildTournament(TournamentType.SWISS);
        component.saveProperties(component.tournament).subscribe();

        const savedKeys = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([property]) => property.propertyKey);
        expect(savedKeys).toEqual([
            TournamentExtraPropertyKey.SWISS_AVOID_REPEATED_PAIRINGS,
            TournamentExtraPropertyKey.SWISS_TIE_BREAK_RULE
        ]);
    });

    it('should save plain property values with the main form', () => {
        component.tournament = buildTournament(TournamentType.CHAMPIONSHIP);
        component.areFightsMaximized = true;
        component.saveProperties(component.tournament).subscribe();

        const property = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([item]) => item)
            .find(item => item.propertyKey === TournamentExtraPropertyKey.MAXIMIZE_FIGHTS);
        expect(property?.propertyValue).toBe('true');
    });

    it('should surface a failed property save instead of completing successfully', () => {
        component.tournament = buildTournament(TournamentType.SWISS);
        tournamentExtendedPropertiesServiceSpy.update.mockReturnValue(of(undefined) as any);
        const errorSpy = vi.fn().mockName('error');

        component.saveProperties(component.tournament).subscribe({ error: errorSpy });

        expect(errorSpy).toHaveBeenCalled();
    });

    // ─── Swiss ───────────────────────────────────────────────────────────────────

    describe('Swiss tournament', () => {

        it('should set canConfigureSwiss to true only for SWISS type', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.ngOnInit();
            expect(component.canConfigureSwiss).toBe(true);
        });

        it('should set canConfigureSwiss to false for non-Swiss types', () => {
            for (const type of [TournamentType.LEAGUE, TournamentType.CHAMPIONSHIP, TournamentType.SENBATSU, TournamentType.LOOP]) {
                component.tournament = buildTournament(type);
                component.ngOnInit();
                expect(component.canConfigureSwiss, `type ${type}`).toBe(false);
            }
        });

        it('should set Swiss default properties in constructor', () => {
            expect(component.swissRounds).toBeNull();
            expect(component.swissTieBreakRule).toBe(SwissTieBreakRule.BUCHHOLZ);
            expect(component.swissAvoidRepeatedPairings).toBe(true);
        });

        it('should initialize swissTieBreakRuleValues with all 5 rules in constructor', () => {
            expect((component as any).swissTieBreakRuleValues).toHaveLength(5);
            const values: string[] = (component as any).swissTieBreakRuleValues.map((v: any) => v.value);
            expect(values).toContain(SwissTieBreakRule.BUCHHOLZ);
            expect(values).toContain(SwissTieBreakRule.MEDIAN_BUCHHOLZ);
            expect(values).toContain(SwissTieBreakRule.SONNEBORN_BERGER);
            expect(values).toContain(SwissTieBreakRule.DIRECT_ENCOUNTER);
            expect(values).toContain(SwissTieBreakRule.POINT_DIFFERENTIAL);
        });

        it('should prefill inherited SWISS_ROUNDS for a new tournament', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.tournament.id = undefined;
            tournamentExtendedPropertiesServiceSpy.getLatest.mockReturnValue(of([
                { propertyKey: TournamentExtraPropertyKey.SWISS_ROUNDS, propertyValue: '4' } as any
            ]));

            component.ngOnInit();

            expect(component.swissRounds).toBe(4);
            expect(component.propertiesLoaded).toBe(true);
        });

        it('should save a changed inherited SWISS_ROUNDS value', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.tournament.id = undefined;
            tournamentExtendedPropertiesServiceSpy.getLatest.mockReturnValue(of([
                { propertyKey: TournamentExtraPropertyKey.SWISS_ROUNDS, propertyValue: '4' } as any
            ]));
            component.ngOnInit();

            component.swissRounds = 6;
            component.saveProperties(component.tournament).subscribe();

            const savedRounds = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([property]) => property)
                .find(property => property.propertyKey === TournamentExtraPropertyKey.SWISS_ROUNDS);
            expect(savedRounds?.propertyValue).toBe('6');
        });

        it('should keep SWISS_ROUNDS blank when the inherited value is empty', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.tournament.id = undefined;
            tournamentExtendedPropertiesServiceSpy.getLatest.mockReturnValue(of([
                { propertyKey: TournamentExtraPropertyKey.SWISS_ROUNDS, propertyValue: '' } as any
            ]));

            component.ngOnInit();

            expect(component.swissRounds).toBeNull();
        });

        it('should load persisted Swiss properties in ngOnInit', () => {
            tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([
                { propertyKey: TournamentExtraPropertyKey.SWISS_TIE_BREAK_RULE, propertyValue: SwissTieBreakRule.SONNEBORN_BERGER } as any,
                { propertyKey: TournamentExtraPropertyKey.SWISS_AVOID_REPEATED_PAIRINGS, propertyValue: 'false' } as any,
                { propertyKey: TournamentExtraPropertyKey.SWISS_ROUNDS, propertyValue: '5' } as any
            ]));

            component.tournament = buildTournament(TournamentType.SWISS);
            component.ngOnInit();

            expect(component.swissTieBreakRule).toBe(SwissTieBreakRule.SONNEBORN_BERGER);
            expect(component.swissAvoidRepeatedPairings).toBe(false);
            expect(component.swissRounds).toBe(5);
        });

        it('should use default tieBreakRule when persisted value is unknown', () => {
            tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([
                { propertyKey: TournamentExtraPropertyKey.SWISS_TIE_BREAK_RULE, propertyValue: 'UNKNOWN_RULE' } as any
            ]));

            component.tournament = buildTournament(TournamentType.SWISS);
            component.ngOnInit();

            expect(component.swissTieBreakRule).toBe(SwissTieBreakRule.BUCHHOLZ);
        });

        it('should set swissRounds to null when persisted value is not a number', () => {
            tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([
                { propertyKey: TournamentExtraPropertyKey.SWISS_ROUNDS, propertyValue: 'NaN' } as any
            ]));

            component.tournament = buildTournament(TournamentType.SWISS);
            component.ngOnInit();

            expect(component.swissRounds).toBeNull();
        });

        it('should persist SWISS_TIE_BREAK_RULE on save', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.swissTieBreakRule = SwissTieBreakRule.MEDIAN_BUCHHOLZ;
            component.saveProperties(component.tournament).subscribe();

            const property = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([item]) => item)
                .find(item => item.propertyKey === TournamentExtraPropertyKey.SWISS_TIE_BREAK_RULE);
            expect(property?.propertyValue).toBe(SwissTieBreakRule.MEDIAN_BUCHHOLZ);
        });

        it('should persist SWISS_AVOID_REPEATED_PAIRINGS on save', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.swissAvoidRepeatedPairings = false;
            component.saveProperties(component.tournament).subscribe();

            const property = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([item]) => item)
                .find(item => item.propertyKey === TournamentExtraPropertyKey.SWISS_AVOID_REPEATED_PAIRINGS);
            expect(property?.propertyValue).toBe('false');
        });

        it('should persist SWISS_ROUNDS on save', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.swissRounds = 7;
            component.saveProperties(component.tournament).subscribe();

            const property = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([item]) => item)
                .find(item => item.propertyKey === TournamentExtraPropertyKey.SWISS_ROUNDS);
            expect(property?.propertyValue).toBe('7');
        });

        it('should clear SWISS_ROUNDS when left empty', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.swissRounds = 5;
            component.saveProperties(component.tournament).subscribe();
            tournamentExtendedPropertiesServiceSpy.update.mockClear();

            component.swissRounds = null;
            component.saveProperties(component.tournament).subscribe();

            const property = vi.mocked(tournamentExtendedPropertiesServiceSpy.update).mock.calls.map(([item]) => item)
                .find(item => item.propertyKey === TournamentExtraPropertyKey.SWISS_ROUNDS);
            expect(property?.propertyValue).toBe('');
        });

        it('should not set other tournament type flags when SWISS', () => {
            component.tournament = buildTournament(TournamentType.SWISS);
            component.ngOnInit();

            expect(component.canMaximizeFights).toBe(false);
            expect(component.needsDrawResolution).toBe(false);
            expect(component.canSelectChallengeDistance).toBe(false);
            expect(component.needsFifoWinner).toBe(false);
            expect(component.canAvoidDuplicatedFights).toBe(false);
            expect(component.canResolveOddFightsAsap).toBe(false);
        });

        it('should load each Swiss tieBreakRule value correctly', () => {
            for (const rule of SwissTieBreakRule.toArray()) {
                tournamentExtendedPropertiesServiceSpy.getByTournament.mockReturnValue(of([
                    { propertyKey: TournamentExtraPropertyKey.SWISS_TIE_BREAK_RULE, propertyValue: rule } as any
                ]));
                component.tournament = buildTournament(TournamentType.SWISS);
                component.ngOnInit();
                expect(component.swissTieBreakRule, `rule ${rule}`).toBe(rule);
            }
        });

    });
});
