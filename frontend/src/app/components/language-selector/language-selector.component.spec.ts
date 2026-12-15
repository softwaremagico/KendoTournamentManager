import type { MockedObject } from "vitest";
import { LanguageSelectorComponent } from './language-selector.component';
import { TranslocoService } from '@jsverse/transloco';
import { UserSessionService } from '../../services/user-session.service';

describe('LanguageSelectorComponent', () => {
    let component: LanguageSelectorComponent;
    let translocoService: MockedObject<TranslocoService>;
    let userSessionService: MockedObject<UserSessionService>;

    beforeEach(() => {
        translocoService = {
            getAvailableLangs: vi.fn().mockName("TranslocoService.getAvailableLangs"),
            setActiveLang: vi.fn().mockName("TranslocoService.setActiveLang")
        } as unknown as MockedObject<TranslocoService>;
        userSessionService = {
            getLanguage: vi.fn().mockName("UserSessionService.getLanguage"),
            setLanguage: vi.fn().mockName("UserSessionService.setLanguage")
        } as unknown as MockedObject<UserSessionService>;

        translocoService.getAvailableLangs.mockReturnValue(['es', 'en', 'fr']);
        userSessionService.getLanguage.mockReturnValue('es');

        component = new LanguageSelectorComponent(translocoService, userSessionService);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should load available languages from TranslocoService on construction', () => {
        expect(translocoService.getAvailableLangs).toHaveBeenCalled();
        expect((component as any).languages).toEqual(['es', 'en', 'fr']);
    });

    it('should load the current language from UserSessionService on construction', () => {
        expect(userSessionService.getLanguage).toHaveBeenCalled();
        expect((component as any).selectedLanguage).toBe('es');
    });

    it('should emit onClosed event when close is called', () => {
        vi.spyOn(component.closed, 'emit').mockReturnValue(undefined);

        component.close();

        expect(component.closed.emit).toHaveBeenCalledTimes(1);

        expect(component.closed.emit).toHaveBeenCalledWith();
    });

    it('should switch language by calling both services', () => {
        (component as any).selectedLanguage = 'en';

        component.switchLanguage();

        expect(translocoService.setActiveLang).toHaveBeenCalledTimes(1);

        expect(translocoService.setActiveLang).toHaveBeenCalledWith('en');
        expect(userSessionService.setLanguage).toHaveBeenCalledTimes(1);
        expect(userSessionService.setLanguage).toHaveBeenCalledWith('en');
    });

    it('should handle multiple language switches', () => {
        (component as any).selectedLanguage = 'en';
        component.switchLanguage();

        (component as any).selectedLanguage = 'fr';
        component.switchLanguage();

        expect(translocoService.setActiveLang).toHaveBeenCalledWith('en');
        expect(translocoService.setActiveLang).toHaveBeenCalledWith('fr');
        expect(userSessionService.setLanguage).toHaveBeenCalledWith('en');
        expect(userSessionService.setLanguage).toHaveBeenCalledWith('fr');
    });

    it('should handle empty language list', () => {
        translocoService.getAvailableLangs.mockReturnValue([]);

        const newComponent = new LanguageSelectorComponent(translocoService, userSessionService);

        expect((newComponent as any).languages).toEqual([]);
    });

    it('should handle single language', () => {
        translocoService.getAvailableLangs.mockReturnValue(['es']);

        const newComponent = new LanguageSelectorComponent(translocoService, userSessionService);

        expect((newComponent as any).languages).toHaveLength(1);
        expect((newComponent as any).languages[0]).toBe('es');
    });

    it('should preserve language selection after multiple operations', () => {
        (component as any).selectedLanguage = 'en';
        component.switchLanguage();
        component.close();

        expect((component as any).selectedLanguage).toBe('en');
        expect(translocoService.setActiveLang).toHaveBeenCalledWith('en');
    });
});
