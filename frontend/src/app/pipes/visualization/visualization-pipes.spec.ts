import { DatePipe } from '@angular/common';
import { TranslocoService } from '@jsverse/transloco';
import { Club } from '../../models/club';
import { Participant } from '../../models/participant';
import { NameUtilsService } from '../../services/name-utils.service';
import { UserSessionService } from '../../services/user-session.service';
import { ClubNamePipe } from './club-name-pipe';
import { CustomDatePipe } from './custom-date-pipe';
import { ParticipantNamePipe } from './participant-name-pipe';
import { TableColumnTranslationPipe } from './table-column-translation-pipe';

describe('Visualization pipes', () => {
    it('renders the club name or an empty value', () => {
        const pipe = new ClubNamePipe();
        expect(pipe.transform({ name: 'Kendo Club' } as Club)).toBe('Kendo Club');
        expect(pipe.transform(undefined)).toBe('');
    });

    it('delegates participant names and handles a missing participant', () => {
        const names = {
            getDisplayName: vi.fn().mockName("NameUtilsService.getDisplayName")
        };
        const participant = { name: 'Aki' } as Participant;
        names.getDisplayName.mockReturnValue('Aki Sato');
        const pipe = new ParticipantNamePipe(names as unknown as NameUtilsService);
        expect(pipe.transform(participant)).toBe('Aki Sato');
        expect(names.getDisplayName).toHaveBeenCalledWith(participant);
        expect(pipe.transform(undefined)).toBe('');
    });

    it('formats dates and normalizes missing dates to the epoch', () => {
        const datePipe = {
            transform: vi.fn().mockName("DatePipe.transform")
        };
        datePipe.transform.mockReturnValue('formatted');
        const pipe = new CustomDatePipe(datePipe as unknown as DatePipe);
        expect(pipe.transform(undefined)).toBe('formatted');
        expect(datePipe.transform).toHaveBeenCalledWith(0, 'dd/MM/yyyy');
        pipe.transform('2026-01-02');
        expect(datePipe.transform).toHaveBeenCalledWith('2026-01-02', 'dd/MM/yyyy');
    });

    it('translates booleans and enums while leaving numbers and empty cells unchanged', () => {
        const translate = {
            translate: vi.fn().mockName("TranslocoService.translate")
        };
        translate.translate.mockImplementation((key: string) => `translated:${key}`);
        const session = {
            getLanguage: vi.fn().mockName("UserSessionService.getLanguage")
        };
        session.getLanguage.mockReturnValue('en');
        const pipe = new TableColumnTranslationPipe(translate as unknown as TranslocoService, session as unknown as UserSessionService);
        expect(pipe.transform(7)).toBe(7);
        expect(pipe.transform(true)).toBe('translated:yes');
        expect(pipe.transform(false)).toBe('translated:no');
        expect(pipe.transform('TEAM_WINNER')).toBe('translated:teamWinner');
        expect(pipe.transform('hello')).toBe('translated:hello');
        expect(pipe.transform(null)).toBe('');
        expect(pipe.transform(undefined)).toBe('');
        expect(pipe.transform('')).toBe('');
    });

    it('translates object columns through their stable scalar key only', () => {
        const translate = {
            translate: vi.fn().mockName("TranslocoService.translate")
        };
        translate.translate.mockImplementation((key: string) => `translated:${key}`);
        const session = {
            getLanguage: vi.fn().mockName("UserSessionService.getLanguage")
        };
        session.getLanguage.mockReturnValue('en');
        const pipe = new TableColumnTranslationPipe(translate as unknown as TranslocoService, session as unknown as UserSessionService);
        // TournamentScore exposes scoreType as its stable translation key.
        expect(pipe.transform({ scoreType: 'WIN_OVER_DRAWS' })).toBe('translated:winOverDraws');
        expect(pipe.transform({ scoreType: 7 })).toBe('');
        expect(pipe.transform({})).toBe('');
        expect(translate.translate).toHaveBeenCalledTimes(1);
        expect(translate.translate).toHaveBeenCalledWith('winOverDraws');
    });

    it('formats dates in translated table columns', () => {
        const translate = {
            translate: vi.fn().mockName("TranslocoService.translate")
        };
        const session = {
            getLanguage: vi.fn().mockName("UserSessionService.getLanguage")
        };
        session.getLanguage.mockReturnValue('en');
        const pipe = new TableColumnTranslationPipe(translate as unknown as TranslocoService, session as unknown as UserSessionService);
        const date = new Date(2026, 0, 2, 12, 0);
        expect(pipe.transform(date)).toBe(pipe.pipe.transform(date, 'short'));
        expect(pipe.transform('2026-01-02')).toBe(pipe.pipe.transform(new Date('2026-01-02'), 'short'));
    });
});
