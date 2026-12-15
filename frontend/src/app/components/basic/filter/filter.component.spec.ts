import type { Mock } from "vitest";
import { Subject } from 'rxjs';

import { FilterComponent } from './filter.component';
import { FilterFocusService } from '../../../services/notifications/filter-focus.service';
import { FilterResetService } from '../../../services/notifications/filter-reset.service';

describe('FilterComponent', () => {
    let component: FilterComponent;
    let filterResetService: FilterResetService;
    let filterFocusService: FilterFocusService;

    beforeEach(() => {
        filterResetService = new FilterResetService();
        filterFocusService = new FilterFocusService();
        component = new FilterComponent(filterResetService, filterFocusService);
        component.resetValue = new Subject<boolean>();
    });

    it('should emit the filter text in lowercase when filterValue is called', () => {
        vi.spyOn(component.filterChanged, 'emit').mockReturnValue(undefined);

        component.filterValue('HeLLo World');

        expect(component.filterChanged.emit).toHaveBeenCalledTimes(1);

        expect(component.filterChanged.emit).toHaveBeenCalledWith('hello world');
    });

    it('should read the input value and emit it in lowercase when filtering from an event', () => {
        vi.spyOn(component.filterChanged, 'emit').mockReturnValue(undefined);
        const event = {
            target: {
                value: 'KeNdO'
            }
        } as unknown as Event;

        component.filter(event);

        expect(component.filterChanged.emit).toHaveBeenCalledTimes(1);

        expect(component.filterChanged.emit).toHaveBeenCalledWith('kendo');
    });

    it('should clear the current filter string and emit an empty value when reset is called', () => {
        vi.spyOn(component.filterChanged, 'emit').mockReturnValue(undefined);
        component.filterString = 'active filter';

        component.reset();

        expect(component.filterString).toBe('');
        expect(component.filterChanged.emit).toHaveBeenCalledTimes(1);
        expect(component.filterChanged.emit).toHaveBeenCalledWith('');
    });

    it('should reset when the resetValue input emits', () => {
        vi.spyOn(component.filterChanged, 'emit').mockReturnValue(undefined);
        component.ngOnInit();
        (component.filterChanged.emit as Mock).mockClear();
        component.filterString = 'temporary value';

        component.resetValue.next(true);

        expect(component.filterString).toBe('');
        expect(component.filterChanged.emit).toHaveBeenCalledTimes(1);
        expect(component.filterChanged.emit).toHaveBeenCalledWith('');
    });

    it('should reset when the reset service emits', () => {
        vi.spyOn(component.filterChanged, 'emit').mockReturnValue(undefined);
        component.ngOnInit();
        (component.filterChanged.emit as Mock).mockClear();
        component.filterString = 'temporary value';

        filterResetService.resetFilter.next(true);

        expect(component.filterString).toBe('');
        expect(component.filterChanged.emit).toHaveBeenCalledTimes(1);
        expect(component.filterChanged.emit).toHaveBeenCalledWith('');
    });

    it('should mark the filter as active on focus and inactive on focusout', () => {
        component.focus();
        expect(filterFocusService.isFilterActive.value).toBe(true);

        component.focusout();
        expect(filterFocusService.isFilterActive.value).toBe(false);
    });
});
