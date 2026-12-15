import type { MockedObject } from "vitest";
import { MatSpinnerOverlayComponent } from './mat-spinner-overlay.component';
import { SystemOverloadService } from '../../services/notifications/system-overload.service';
import { ChangeDetectorRef } from '@angular/core';

describe('MatSpinnerOverlayComponent', () => {
    let component: MatSpinnerOverlayComponent;
    let systemOverloadService: SystemOverloadService;
    let changeDetectorRef: MockedObject<ChangeDetectorRef>;

    beforeEach(() => {
        systemOverloadService = new SystemOverloadService();
        changeDetectorRef = {
            detectChanges: vi.fn().mockName("ChangeDetectorRef.detectChanges")
        } as unknown as MockedObject<ChangeDetectorRef>;

        component = new MatSpinnerOverlayComponent(systemOverloadService, changeDetectorRef);
    });

    afterEach(() => {
        component.ngOnDestroy();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should have default input values', () => {
        expect(component.value).toBe(100);
        expect(component.diameter).toBe(100);
        expect(component.mode).toBe('indeterminate');
        expect(component.strokeWidth).toBe(10);
        expect(component.overlay).toBe(false);
        expect(component.color).toBe('primary');
    });

    it('should have initial spinner state as hidden', () => {
        expect(component.showSpinner).toBe(false);
        expect(component.waitBigOperation).toBe(false);
    });

    it('should show spinner when systemOverloadService.isBusy emits true', () => {
        component.ngOnInit();
        systemOverloadService.isBusy.next(true);

        expect(component.showSpinner).toBe(true);
        expect(changeDetectorRef.detectChanges).toHaveBeenCalled();
    });

    it('should hide spinner when systemOverloadService.isBusy emits false', () => {
        component.ngOnInit();
        systemOverloadService.isBusy.next(true);
        expect(component.showSpinner).toBe(true);

        systemOverloadService.isBusy.next(false);

        expect(component.showSpinner).toBe(false);
    });

    it('should set waitBigOperation when systemOverloadService.isTransactionalBusy emits true', () => {
        component.ngOnInit();
        systemOverloadService.isTransactionalBusy.next(true);

        expect(component.waitBigOperation).toBe(true);
        expect(changeDetectorRef.detectChanges).toHaveBeenCalled();
    });

    it('should clear waitBigOperation when systemOverloadService.isTransactionalBusy emits false', () => {
        component.ngOnInit();
        systemOverloadService.isTransactionalBusy.next(true);
        expect(component.waitBigOperation).toBe(true);

        systemOverloadService.isTransactionalBusy.next(false);

        expect(component.waitBigOperation).toBe(false);
    });

    it('should handle multiple state changes', () => {
        component.ngOnInit();

        systemOverloadService.isBusy.next(true);
        expect(component.showSpinner).toBe(true);

        systemOverloadService.isBusy.next(false);
        expect(component.showSpinner).toBe(false);

        systemOverloadService.isTransactionalBusy.next(true);
        expect(component.waitBigOperation).toBe(true);

        systemOverloadService.isTransactionalBusy.next(false);
        expect(component.waitBigOperation).toBe(false);
    });

    it('should allow custom input values', () => {
        component.value = 75;
        component.diameter = 50;
        component.mode = 'determinate';
        component.strokeWidth = 5;
        component.overlay = true;
        component.color = 'accent';

        expect(component.value).toBe(75);
        expect(component.diameter).toBe(50);
        expect(component.mode).toBe('determinate');
        expect(component.strokeWidth).toBe(5);
        expect(component.overlay).toBe(true);
        expect(component.color).toBe('accent');
    });

    it('should show both spinner and wait operation concurrently', () => {
        component.ngOnInit();

        systemOverloadService.isBusy.next(true);
        systemOverloadService.isTransactionalBusy.next(true);

        expect(component.showSpinner).toBe(true);
        expect(component.waitBigOperation).toBe(true);
    });

    it('should unsubscribe from services on destroy', () => {
        component.ngOnInit();
        vi.spyOn(component['destroySubject'], 'next').mockReturnValue(undefined);

        component.ngOnDestroy();

        expect(component['destroySubject'].next).toHaveBeenCalled();
    });
});
