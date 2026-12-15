import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { ParticipantFormPopupComponent } from './participant-form-popup.component';
import { UserSessionService } from '../../../services/user-session.service';
import { CsvService } from '../../../services/csv-service';
import { TranslocoService } from '@jsverse/transloco';

describe('ParticipantFormPopupComponent', () => {
    let component: ParticipantFormPopupComponent;
    let sessionServiceSpy: MockedObject<UserSessionService>;
    let csvServiceSpy: MockedObject<CsvService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;

    beforeEach(() => {
        sessionServiceSpy = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        csvServiceSpy = {
            addParticipants: vi.fn().mockName("CsvService.addParticipants")
        } as unknown as MockedObject<CsvService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;

        sessionServiceSpy.getUser.mockReturnValue({ username: 'admin' } as any);
        translocoServiceSpy.translate.mockReturnValue('translated message');

        component = new ParticipantFormPopupComponent(sessionServiceSpy, csvServiceSpy, biitSnackbarServiceSpy, translocoServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load logged user on ngOnInit', () => {
        component.ngOnInit();

        expect(sessionServiceSpy.getUser).toHaveBeenCalled();
        expect((component as any).loggedUser).toEqual({ username: 'admin' } as any);
    });

    it('should import participants, show success notification and emit onSaved when csv has no errors', () => {
        csvServiceSpy.addParticipants.mockReturnValue(of([]));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        const file = new File(['name,lastname'], 'participants.csv', { type: 'text/csv' });
        const input = document.createElement('input');
        const fileList = {
            length: 1,
            item: (_index: number) => file
        } as unknown as FileList;

        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => fileList
        });

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(csvServiceSpy.addParticipants).toHaveBeenCalledTimes(1);

        expect(csvServiceSpy.addParticipants).toHaveBeenCalledWith(file);
        expect(translocoServiceSpy.translate).toHaveBeenCalledWith('infoParticipantStored');
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated message', NotificationType.SUCCESS);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should show error notification when csv import returns failing participants', () => {
        csvServiceSpy.addParticipants.mockReturnValue(of([{ name: 'Duplicated Participant' }] as any));

        const file = new File(['name,lastname'], 'participants.csv', { type: 'text/csv' });
        const input = document.createElement('input');
        const fileList = {
            length: 1,
            item: (_index: number) => file
        } as unknown as FileList;

        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => fileList
        });

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(translocoServiceSpy.translate).toHaveBeenCalledWith('failedOnCsvField', { element: 'Duplicated Participant' });
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated message', NotificationType.ERROR);
    });

    it('should not call csv service when no file is provided', () => {
        const input = document.createElement('input');
        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => null
        });

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(csvServiceSpy.addParticipants).not.toHaveBeenCalled();
    });
});
