import { ProgressBarComponent } from './progress-bar.component';

describe('ProgressBarComponent', () => {
    let component: ProgressBarComponent;

    beforeEach(() => {
        vi.useFakeTimers();
        component = new ProgressBarComponent();
    });

    afterEach(() => {
        if (component.intervalId) {
            clearInterval(component.intervalId);
        }
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should have default input values', () => {
        expect(component.text).toBeUndefined();
        expect(component.hint).toBeUndefined();
        expect(component.percentage).toBe(50);
        expect(component.barIcon).toBe('attack');
        expect(component.drawnPercentage).toBe(0);
    });

    it('should increment drawnPercentage on ngOnInit', () => {
        component.percentage = 10;
        component.ngOnInit();

        vi.advanceTimersByTime(100);
        expect(component.drawnPercentage).toBeGreaterThan(0);
    });

    it('should not exceed the percentage value', () => {
        component.percentage = 25;
        component.ngOnInit();

        vi.advanceTimersByTime(200);
        expect(component.drawnPercentage).toBeLessThanOrEqual(component.percentage);
    });

    it('should reach the target percentage', () => {
        component.percentage = 5;
        component.ngOnInit();

        vi.advanceTimersByTime(300);
        expect(component.drawnPercentage).toBe(component.percentage);
    });

    it('should stop incrementing when reaching the percentage', () => {
        component.percentage = 3;
        component.ngOnInit();

        vi.advanceTimersByTime(200);
        const finalValue = component.drawnPercentage;
        expect(finalValue).toBe(3);
        vi.advanceTimersByTime(100);
        expect(component.drawnPercentage).toBe(finalValue);
    });

    it('should clear the interval when progressInLoading is called at 100%', () => {
        vi.spyOn(window, 'clearInterval').mockReturnValue(undefined);
        component.intervalId = setInterval(() => { }, 50);
        component.drawnPercentage = 100;

        component.progressInLoading();

        expect(window.clearInterval).toHaveBeenCalled();
    });

    it('should not clear the interval when progressInLoading is called before 100%', () => {
        vi.spyOn(window, 'clearInterval').mockReturnValue(undefined);
        component.intervalId = setInterval(() => { }, 50);
        component.drawnPercentage = 50;

        component.progressInLoading();

        expect(window.clearInterval).not.toHaveBeenCalled();
    });

    it('should handle zero percentage', () => {
        component.percentage = 0;
        component.ngOnInit();

        vi.advanceTimersByTime(100);
        expect(component.drawnPercentage).toBe(0);
    });

    it('should handle high percentage values', () => {
        component.percentage = 95;
        component.ngOnInit();

        vi.advanceTimersByTime(200);
        expect(component.drawnPercentage).toBeLessThanOrEqual(95);
        expect(component.drawnPercentage).toBeGreaterThan(0);
    });
});

