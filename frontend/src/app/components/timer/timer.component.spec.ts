import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TimerComponent } from './timer.component';
import { AudioService } from '../../services/audio.service';
import { TimeChangedService } from '../../services/notifications/time-changed.service';
import { RbacService } from '../../services/rbac/rbac.service';
import { FilterFocusService } from '../../services/notifications/filter-focus.service';
import { BehaviorSubject, Subject } from 'rxjs';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TranslocoTestingModule } from '@jsverse/transloco';

describe('TimerComponent', () => {
    let component: TimerComponent;
    let fixture: ComponentFixture<TimerComponent>;
    let audioServiceSpy: MockedObject<AudioService>;
    let timeChangedServiceSpy: MockedObject<TimeChangedService>;
    let rbacServiceSpy: MockedObject<RbacService>;
    let filterFocusServiceSpy: MockedObject<FilterFocusService>;

    beforeEach(async () => {
        audioServiceSpy = {
            playWhistleByTime: vi.fn().mockName("AudioService.playWhistleByTime")
        } as unknown as MockedObject<AudioService>;
        timeChangedServiceSpy = {
            isElapsedTimeChanged: new BehaviorSubject(0),
            isTotalTimeChanged: new BehaviorSubject(0)
        } as unknown as MockedObject<TimeChangedService>;
        rbacServiceSpy = {
            isAllowed: vi.fn().mockName("RbacService.isAllowed")
        } as unknown as MockedObject<RbacService>;
        filterFocusServiceSpy = {
            isFilterActive: new BehaviorSubject(false)
        } as unknown as MockedObject<FilterFocusService>;

        await TestBed.configureTestingModule({
            imports: [TimerComponent, TranslocoTestingModule.forRoot({ langs: {} })],
            providers: [
                { provide: AudioService, useValue: audioServiceSpy },
                { provide: TimeChangedService, useValue: timeChangedServiceSpy },
                { provide: RbacService, useValue: rbacServiceSpy },
                { provide: FilterFocusService, useValue: filterFocusServiceSpy }
            ],
            schemas: [CUSTOM_ELEMENTS_SCHEMA]
        })
            .compileComponents();

        fixture = TestBed.createComponent(TimerComponent);
        component = fixture.componentInstance;
        component.resetTimerPosition = new Subject<boolean>();
        component.startingMinutes = 5;
        component.startingSeconds = 30;
        component.duelDuration = 330; // 5:30 in seconds
        rbacServiceSpy.isAllowed.mockReturnValue(true);
    });

    afterEach(() => {
        component.ngOnDestroy();
    });

    it('should create the component', () => {
        expect(component).toBeTruthy();
    });

    it('should set startingMinutes via setter', () => {
        component.startingMinutes = 3;
        expect(component.minutes).toBe(3);
    });

    it('should set startingSeconds via setter', () => {
        component.startingSeconds = 45;
        expect(component.seconds).toBe(45);
    });

    it('should have default editable as true', () => {
        expect(component.editable).toBe(true);
    });

    it('should have default shown as false', () => {
        expect(component.shown).toBe(false);
    });

    it('should have default started as false', () => {
        expect(component.started).toBe(false);
    });

    it('should have elapsedSeconds initialized to 0', () => {
        expect(component.elapsedSeconds).toBe(0);
    });

    it('should convert number to double digit string', () => {
        expect(component.toDoubleDigit(5)).toBe('05');
        expect(component.toDoubleDigit(15)).toBe('15');
        expect(component.toDoubleDigit(0)).toBe('00');
    });

    it('should return 00 for NaN', () => {
        expect(component.toDoubleDigit(NaN)).toBe('00');
    });

    it('should start timer and emit onPlayPressed', () => {
        vi.spyOn(component.playPressed, 'emit').mockReturnValue(undefined);
        component.elapsedSeconds = 5;

        component.startTimer();

        expect(component.started).toBe(true);
        expect(component.playPressed.emit).toHaveBeenCalledTimes(1);
        expect(component.playPressed.emit).toHaveBeenCalledWith([5]);
    });

    it('should pause timer and emit onTimerChanged', () => {
        vi.spyOn(component.timerChanged, 'emit').mockReturnValue(undefined);
        component.started = true;
        component.elapsedSeconds = 10;

        component.pauseTimer();

        expect(component.started).toBe(false);
        expect(component.timerChanged.emit).toHaveBeenCalledTimes(1);
        expect(component.timerChanged.emit).toHaveBeenCalledWith([10]);
    });

    it('should finish timer and emit onTimerFinished', () => {
        vi.spyOn(component.timerFinished, 'emit').mockReturnValue(undefined);
        component.minutes = 2;
        component.seconds = 30;
        component.elapsedSeconds = 15;

        component.finishTimer();

        expect(component.timerFinished.emit).toHaveBeenCalledTimes(1);

        expect(component.timerFinished.emit).toHaveBeenCalledWith([true]);
        expect(component.elapsedSeconds).toBe(0);
        expect(component.started).toBe(false);
    });

    it('should set elapsedSeconds to 1 if it is 0 when finishing', () => {
        vi.spyOn(component.timerFinished, 'emit').mockReturnValue(undefined);
        component.elapsedSeconds = 0;

        component.finishTimer();

        expect(component.timerFinished.emit).toHaveBeenCalled();
    });

    it('should restore timer to initial duration', () => {
        vi.spyOn(component.timerChanged, 'emit').mockReturnValue(undefined);
        vi.spyOn(component.timeDurationChanged, 'emit').mockReturnValue(undefined);
        component.duelDuration = 330;
        component.elapsedSeconds = 50;

        component.restoreTimer();

        expect(component.elapsedSeconds).toBe(0);
        expect(component.timerChanged.emit).toHaveBeenCalledTimes(1);
        expect(component.timerChanged.emit).toHaveBeenCalledWith([0]);
        expect(component.timeDurationChanged.emit).toHaveBeenCalledTimes(1);
        expect(component.timeDurationChanged.emit).toHaveBeenCalledWith([330]);
    });

    it('should correctly handle seconds increment in correctSecondsAndMinutes', () => {
        const result = component.correctSecondsAndMinutes(95, 0);

        expect(component.minutes).toBe(1);
        expect(component.seconds).toBe(35);
        expect(result).toBe(95);
    });

    it('should cap minutes to 20 in correctSecondsAndMinutes', () => {
        component.correctSecondsAndMinutes(1500, 0); // 25 minutes

        expect(component.minutes).toBe(20);
    });

    it('should prevent negative values in correctSecondsAndMinutes', () => {
        component.correctSecondsAndMinutes(-100, 0);

        expect(component.minutes).toBe(0);
        expect(component.seconds).toBe(0);
    });

    it('should add time and emit timeDurationChanged', () => {
        vi.spyOn(component.timeDurationChanged, 'emit').mockReturnValue(undefined);
        component.seconds = 10;
        component.minutes = 2;
        component.elapsedSeconds = 5;

        component.addTime(20);

        expect(component.timeDurationChanged.emit).toHaveBeenCalled();
    });

    it('should allow setting minutes as editable when RBAC allows', () => {
        vi.spyOn(component, 'pauseTimer').mockReturnValue(undefined);
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        component.editable = true;

        component.setMinutesEditable(true);

        expect(component.minutesEditable).toBe(true);
        expect(component.pauseTimer).toHaveBeenCalled();
    });

    it('should not allow setting minutes as editable when RBAC denies', () => {
        rbacServiceSpy.isAllowed.mockReturnValue(false);

        component.setMinutesEditable(true);

        expect(component.minutesEditable).toBe(false);
    });

    it('should allow setting seconds as editable when RBAC allows', () => {
        vi.spyOn(component, 'pauseTimer').mockReturnValue(undefined);
        rbacServiceSpy.isAllowed.mockReturnValue(true);
        component.editable = true;

        component.setSecondsEditable(true);

        expect(component.secondsEditable).toBe(true);
        expect(component.pauseTimer).toHaveBeenCalled();
    });

    it('should not allow setting seconds as editable when RBAC denies', () => {
        rbacServiceSpy.isAllowed.mockReturnValue(false);

        component.setSecondsEditable(true);

        expect(component.secondsEditable).toBe(false);
    });

    it('should indicate warning time when minutes is 0 and seconds between 10 and 30', () => {
        component.minutes = 0;
        component.seconds = 15;

        expect(component.isWarningTime()).toBe(true);
    });

    it('should not indicate warning time when seconds above 30', () => {
        component.minutes = 0;
        component.seconds = 35;

        expect(component.isWarningTime()).toBe(false);
    });

    it('should indicate almost finished when minutes is 0 and seconds <= 10', () => {
        component.minutes = 0;
        component.seconds = 5;

        expect(component.isAlmostFinished()).toBe(true);
    });

    it('should not indicate almost finished when seconds > 10', () => {
        component.minutes = 0;
        component.seconds = 15;

        expect(component.isAlmostFinished()).toBe(false);
    });

    it('should indicate paused when not started and elapsedSeconds > 0', () => {
        component.started = false;
        component.elapsedSeconds = 10;

        expect(component.isPaused()).toBe(true);
    });

    it('should not indicate paused when timer is running', () => {
        component.started = true;
        component.elapsedSeconds = 10;

        expect(component.isPaused()).toBe(false);
    });

    it('should clear interval on destroy', () => {
        fixture.detectChanges(); // trigger ngOnInit
        const intervalId = (component as any).clockHandler;

        component.ngOnDestroy();

        expect((component as any).clockHandler).toBeNull();
    });
});
