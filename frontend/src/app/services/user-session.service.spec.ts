import type { MockedObject } from "vitest";
import { CookieService } from 'ngx-cookie-service';
import { UserSessionService } from './user-session.service';
import { AuthenticatedUser } from '../models/authenticated-user';

describe('UserSessionService', () => {
    let cookies: MockedObject<CookieService>;
    let service: UserSessionService;
    let localBefore: Record<string, string>;
    let sessionBefore: Record<string, string>;

    function snapshot(storage: Storage): Record<string, string> {
        const result: Record<string, string> = {};
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i)!;
            result[key] = storage.getItem(key)!;
        }
        return result;
    }

    function restore(storage: Storage, values: Record<string, string>): void {
        storage.clear();
        Object.entries(values).forEach(([key, value]) => storage.setItem(key, value));
    }

    function user(): AuthenticatedUser {
        const authenticatedUser: AuthenticatedUser = new AuthenticatedUser();
        authenticatedUser.username = 'aki';
        authenticatedUser.tenantId = 9;
        return authenticatedUser;
    }

    beforeEach(() => {
        localBefore = snapshot(localStorage);
        sessionBefore = snapshot(sessionStorage);
        localStorage.clear();
        sessionStorage.clear();
        cookies = {
            get: vi.fn().mockName("CookieService.get"),
            set: vi.fn().mockName("CookieService.set"),
            delete: vi.fn().mockName("CookieService.delete")
        } as unknown as MockedObject<CookieService>;
        service = new UserSessionService(cookies);
    });

    afterEach(() => {
        restore(localStorage, localBefore);
        restore(sessionStorage, sessionBefore);
    });

    it('stores and clears the selected language', () => {
        service.setLanguage('es');
        expect(cookies.set).toHaveBeenCalledWith('selectedLanguage', 'es');
        cookies.get.mockReturnValue('es');
        expect(service.getLanguage()).toBe('es');
        service.setLanguage(undefined);
        expect(cookies.delete).toHaveBeenCalledWith('selectedLanguage');
    });

    it('stores and clears selected tournament and participant', () => {
        service.setSelectedTournament('12');
        expect(sessionStorage.getItem('lastSelectedTournament')).toBe('12');
        expect(localStorage.getItem('tournamentId')).toBe('12');
        service.setSelectedParticipant('8');
        expect(service.getSelectedParticipant()).toBe('8');
        service.setSelectedTournament(undefined);
        service.setSelectedParticipant(undefined);
        expect(localStorage.getItem('tournamentId')).toBeNull();
        expect(service.getSelectedParticipant()).toBeNull();
    });

    it('persists and clears display preferences', () => {
        service.setItemsPerPage(25);
        service.enableSwappedColors();
        service.enableSwappedTeams();
        service.enableNightMode();
        expect(service.getItemsPerPage()).toBe(25);
        expect(service.getSwappedColors()).toBe(true);
        expect(service.getSwappedTeams()).toBe(true);
        expect(service.getNightMode()).toBe(true);
        service.setItemsPerPage(undefined);
        service.disableSwappedColors();
        service.disableSwappedTeams();
        service.disableNightMode();
        expect(service.getItemsPerPage()).toBe(0);
        expect(service.getSwappedColors()).toBe(false);
        expect(service.getSwappedTeams()).toBe(false);
        expect(service.getNightMode()).toBe(false);
    });

    it('keeps only non-secret session metadata and clears it on logout', () => {
        service.setExpirationDate(Date.now() + 60000);
        service.setUser(user(), true);
        expect(service.getLocalAuthExpiration()).toBeGreaterThan(Date.now());
        expect(service.isLoggedIn).toBe(true);
        expect(localStorage.getItem('.jwt')).toBeNull();

        service.clearToken();
        expect(service.getLocalAuthExpiration()).toBeNull();
        expect(localStorage.getItem('.user')).toBeNull();
        expect(service.isLoggedIn).toBe(false);
    });

    it('never stores an access token and purges legacy JWTs on startup', () => {
        const expires: number = Date.now() + 60000;
        localStorage.setItem('.jwt', 'old-token');
        sessionStorage.setItem('.jwt', 'old-token');
        localStorage.setItem('.jwt_expires', String(expires));
        localStorage.setItem('.user', JSON.stringify(user()));

        const restored: UserSessionService = new UserSessionService(cookies);

        expect(localStorage.getItem('.jwt')).toBeNull();
        expect(sessionStorage.getItem('.jwt')).toBeNull();
        expect(restored.isLoggedIn).toBe(true);
        expect(restored.getUser()?.tenantId).toBe(9);
    });

    it('removes expired stored credentials on startup', () => {
        localStorage.setItem('.jwt', 'old-token');
        localStorage.setItem('.jwt_expires', '1');
        new UserSessionService(cookies);
        expect(localStorage.getItem('.jwt')).toBeNull();
        expect(localStorage.getItem('.jwt_expires')).toBeNull();
    });

    it('restores a session-only user without local metadata', () => {
        const expires: number = Date.now() + 60000;
        sessionStorage.setItem('.jwt_expires', String(expires));
        sessionStorage.setItem('.user', JSON.stringify(user()));

        const restored: UserSessionService = new UserSessionService(cookies);

        expect(restored.isLoggedIn).toBe(true);
        expect(restored.getUser()?.tenantId).toBe(9);
        expect(restored.getExpirationDate()?.getTime()).toBe(expires);
    });

    it('ignores malformed session metadata and clears the session', () => {
        sessionStorage.setItem('.jwt_expires', String(Date.now() + 60000));
        sessionStorage.setItem('.user', '{not-json');

        const restored: UserSessionService = new UserSessionService(cookies);

        expect(restored.isLoggedIn).toBe(false);
        expect(restored.getUser()).toBeUndefined();
        expect(sessionStorage.getItem('.user')).toBeNull();
    });

    it('detects expiry from local or session storage', () => {
        expect(service.isTokenExpired()).toBe(true);

        localStorage.setItem('.jwt_expires', String(Date.now() + 60000));
        service.setUser(user());
        expect(service.isTokenExpired()).toBe(false);
        expect(service.isLoggedIn).toBe(true);

        localStorage.setItem('.jwt_expires', '1');
        expect(service.isTokenExpired()).toBe(true);
    });

    it('returns no expiration date when nothing is stored', () => {
        expect(service.getExpirationDate()).toBeNull();
    });
});
