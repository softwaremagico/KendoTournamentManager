import type { MockedObject } from "vitest";
import { EventEmitter } from '@angular/core';
import { AuthenticatedUserFormPopupComponent } from './authenticated-user-form-popup.component';
import { TranslocoService } from '@jsverse/transloco';
import { AuthenticatedUser } from '../../../models/authenticated-user';

describe('AuthenticatedUserFormPopupComponent', () => {
    let component: AuthenticatedUserFormPopupComponent;
    let translocoServiceSpy: MockedObject<TranslocoService>;

    beforeEach(() => {
        translocoServiceSpy = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        component = new AuthenticatedUserFormPopupComponent(translocoServiceSpy);
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should initialize output event emitters', () => {
        expect(component.closed instanceof EventEmitter).toBe(true);
        expect(component.saved instanceof EventEmitter).toBe(true);
        expect(component.errorEvent instanceof EventEmitter).toBe(true);
    });

    it('should initialize errors map as empty', () => {
        expect((component as any).errors.size).toBe(0);
    });

    it('should keep assigned user input', () => {
        const user = {
            id: 1,
            username: 'john',
            roles: []
        } as unknown as AuthenticatedUser;

        component.user = user;

        expect(component.user).toBe(user);
    });
});
