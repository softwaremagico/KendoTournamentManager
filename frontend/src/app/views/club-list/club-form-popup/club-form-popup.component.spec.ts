import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { BiitSnackbarService, NotificationType } from '@biit-solutions/wizardry-theme/info';
import { ClubFormPopupComponent } from './club-form-popup.component';
import { UserSessionService } from '../../../services/user-session.service';
import { CsvService } from '../../../services/csv-service';
import { TranslocoService } from '@jsverse/transloco';

describe('ClubFormPopupComponent', () => {
    let component: ClubFormPopupComponent;
    let sessionServiceSpy: MockedObject<UserSessionService>;
    let csvServiceSpy: MockedObject<CsvService>;
    let biitSnackbarServiceSpy: MockedObject<BiitSnackbarService>;
    let translocoServiceSpy: MockedObject<TranslocoService>;

    beforeEach(() => {
        sessionServiceSpy = {
            getUser: vi.fn().mockName("UserSessionService.getUser")
        } as unknown as MockedObject<UserSessionService>;
        csvServiceSpy = {
            addClubs: vi.fn().mockName("CsvService.addClubs")
        } as unknown as MockedObject<CsvService>;
        biitSnackbarServiceSpy = {
            showNotification: vi.fn().mockName("BiitSnackbarService.showNotification")
        } as unknown as MockedObject<BiitSnackbarService>;
        translocoServiceSpy = {
            selectTranslate: vi.fn().mockName("TranslocoService.selectTranslate")
        } as unknown as MockedObject<TranslocoService>;

        sessionServiceSpy.getUser.mockReturnValue({ username: 'admin' } as any);
        translocoServiceSpy.selectTranslate.mockReturnValue(of('translated message'));

        component = new ClubFormPopupComponent(sessionServiceSpy, csvServiceSpy, biitSnackbarServiceSpy, translocoServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load logged user on ngOnInit', () => {
        component.ngOnInit();

        expect(sessionServiceSpy.getUser).toHaveBeenCalled();
        expect((component as any).loggedUser).toEqual({ username: 'admin' } as any);
    });

    it('should import clubs, show success notification and emit onSaved when csv has no errors', () => {
        csvServiceSpy.addClubs.mockReturnValue(of([]));
        vi.spyOn(component.saved, 'emit').mockReturnValue(undefined);

        const file = new File(['name,country'], 'clubs.csv', { type: 'text/csv' });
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

        expect(csvServiceSpy.addClubs).toHaveBeenCalledTimes(1);

        expect(csvServiceSpy.addClubs).toHaveBeenCalledWith(file);
        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('clubStored');
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated message', NotificationType.SUCCESS);
        expect(component.saved.emit).toHaveBeenCalled();
    });

    it('should show error notification when csv import returns failing clubs', () => {
        csvServiceSpy.addClubs.mockReturnValue(of([{ name: 'Duplicated Club' }] as any));

        const file = new File(['name,country'], 'clubs.csv', { type: 'text/csv' });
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

        expect(translocoServiceSpy.selectTranslate).toHaveBeenCalledWith('failedOnCsvField', { element: 'Duplicated Club' });
        expect(biitSnackbarServiceSpy.showNotification).toHaveBeenCalledWith('translated message', NotificationType.ERROR);
    });

    it('should not call csv service when no file is provided', () => {
        const input = document.createElement('input');
        Object.defineProperty(input, 'files', {
            configurable: true,
            get: () => null
        });

        component.handleFileInput({ currentTarget: input } as unknown as Event);

        expect(csvServiceSpy.addClubs).not.toHaveBeenCalled();
    });
});
