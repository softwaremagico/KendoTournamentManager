import type { MockedObject } from "vitest";
import { ChangeDetectorRef } from '@angular/core';
import { Subject } from 'rxjs';
import { BiitSnackbarService } from '@biit-solutions/wizardry-theme/info';
import { SnackbarComponent } from './snackbar.component';

describe('SnackbarComponent', () => {
    let component: SnackbarComponent;
    let notifications$: Subject<unknown[]>;
    let cdr: MockedObject<ChangeDetectorRef>;

    beforeEach(() => {
        notifications$ = new Subject<unknown[]>();
        const snackbarService = {
            getNotifications$: notifications$.asObservable()
        };
        cdr = {
            detectChanges: vi.fn().mockName("ChangeDetectorRef.detectChanges")
        } as unknown as MockedObject<ChangeDetectorRef>;
        component = new SnackbarComponent(snackbarService as unknown as BiitSnackbarService, cdr);
    });

    it('copies the notifications and refreshes the view on every update', () => {
        component.ngOnInit();
        const notifications = [{ id: 1 }];

        notifications$.next(notifications);

        expect((component as unknown as {
            notifications: unknown[];
        }).notifications).toEqual(notifications);
        expect(cdr.detectChanges).toHaveBeenCalled();
    });

    it('stops listening when destroyed', () => {
        component.ngOnInit();
        component.ngOnDestroy();
        notifications$.next([{ id: 1 }]);

        expect(cdr.detectChanges).not.toHaveBeenCalled();
    });
});
