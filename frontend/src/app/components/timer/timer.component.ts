import {ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnInit, Output} from '@angular/core';
import {AudioService} from "../../services/audio.service";
import {TimeChangedService} from "../../services/notifications/time-changed.service";
import {Subject, takeUntil} from "rxjs";
import {RbacBasedComponent} from "../RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import { CdkDragEnd, Point, CdkDrag, CdkDragHandle } from "@angular/cdk/drag-drop";
import {RbacActivity} from "../../services/rbac/rbac.activity";
import {FilterFocusService} from "../../services/notifications/filter-focus.service";
import { TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import { MatIcon } from '@angular/material/icon';
import { NgClass } from '@angular/common';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { HasPermissionPipe } from '../../pipes/has-permission.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'popup-timer',
    templateUrl: './timer.component.html',
    styleUrls: ['./timer.component.scss'],
    imports: [TranslocoDirective, CdkDrag, MatIcon, CdkDragHandle, NgClass, BiitPopupModule, BiitButtonModule, TranslocoPipe, HasPermissionPipe]
})
export class TimerComponent extends RbacBasedComponent implements OnInit {

  @Input()
  set startingMinutes(value: number) {
    this.minutes = value;
  }

  @Input()
  editable: boolean = true;

  @Input()
  shown: boolean = false;

  private keysControls: boolean;

  @Input()
  duelDuration: number;

  @Input()
  set startingSeconds(value: number) {
    this.seconds = value;
  }

  @Input()
  resetTimerPosition: Subject<boolean>;

  @Output() timerFinished: EventEmitter<boolean[]> = new EventEmitter();
  @Output() timerChanged: EventEmitter<any> = new EventEmitter();
  @Output() softTimerChanged: EventEmitter<any> = new EventEmitter();
  @Output() playPressed: EventEmitter<any> = new EventEmitter();
  @Output() timeDurationChanged: EventEmitter<any> = new EventEmitter();
  @Output() timerClosed: EventEmitter<any> = new EventEmitter();

  minutes: number;
  seconds: number;
  private clockHandler: ReturnType<typeof setInterval> | null;
  elapsedSeconds: number = 0;
  private alarmRinging: boolean;
  totalTime: number;
  started: boolean = false;
  minutesEditable: boolean = false;
  secondsEditable: boolean = false;
  private clickedElement: HTMLElement;

  timerPosition: Point = {x: 0, y: 0};

  protected confirmReset: boolean = false;


  constructor(public readonly audioService: AudioService, private readonly timeChangedService: TimeChangedService,
              rbacService: RbacService, private readonly filterFocusService: FilterFocusService) {
    super(rbacService);
    this.started = false;
  }

  ngOnInit(): void {

    //Enable/Disable key controls if the filter is in use.
    this.filterFocusService.isFilterActive.subscribe((_value: boolean): void => {
      this.keysControls = !_value;
    })

    this.clockHandler = setInterval((): void => {
      this.secondElapsed();
    }, 1000);
    this.timeChangedService.isElapsedTimeChanged.pipe(takeUntil(this.destroySubject)).subscribe((elapsedTime: number): void => {
      this.elapsedSeconds = elapsedTime;
    });
    this.timeChangedService.isTotalTimeChanged.pipe(takeUntil(this.destroySubject)).subscribe((totalTime: number): void => {
      this.resetVariablesAsSeconds(totalTime, false);
      this.totalTime = totalTime;
    });

    this.resetTimerPosition.subscribe(() => this.timerPosition = {x: 0, y: 0});

    this.editable = this.editable && this.rbacService.isAllowed(RbacActivity.EDIT_FIGHT_TIME);
  }

  override ngOnDestroy(): void {
    if (this.clockHandler != null) {
      clearInterval(this.clockHandler);
      this.clockHandler = null;
    }
  }


  @HostListener('document:keypress', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (this.shown && !this.secondsEditable && !this.minutesEditable && this.editable && this.keysControls) {
      if (event.key === ' ') {
        if (this.started) {
          this.pauseTimer();
        } else {
          this.startTimer();
        }
      } else if (event.key === 'Enter') {
        this.finishTimer();
      }
    }
  }


  @HostListener('document:keydown', ['$event'])
  handleKeyboardNonPrintableEvent(event: KeyboardEvent): void {
    if (!this.secondsEditable && !this.minutesEditable && this.editable && this.keysControls) {
      if (event.key === 'Home' || event.key === 'Backspace') {
        this.restoreTimer();
      } else if (event.key === 'Escape') {
        this.timerClosed.emit(true);
      }
    }
  }


  resetVariablesAsSeconds(rawSeconds: number, started: boolean): void {
    this.correctSecondsAndMinutes(rawSeconds - this.elapsedSeconds, 0);
    this.started = started;
  }

  resetVariables(minutes: number, seconds: number, started: boolean): void {
    this.resetVariablesAsSeconds(minutes * 60 + seconds, started);
  }

  startTimer(): void {
    this.started = true;
    this.playPressed.emit([this.elapsedSeconds]);
    this.alarmRinging = false;
  };

  pauseTimer(): void {
    this.started = false;
    this.timerChanged.emit([this.elapsedSeconds]);
  };

  finishTimer() {
    if (!this.elapsedSeconds) {
      this.elapsedSeconds = 1;
    }
    this.timerFinished.emit([true]);
    this.resetVariables(this.minutes, this.seconds, false);
    this.alarmRinging = false;
    this.elapsedSeconds = 0;
    //Removing focus from the button for finishing timer, or space key will also finish the duel.
    if (document.activeElement) {
      (document.activeElement as HTMLElement).blur();
    }
  };

  restoreTimer(): void {
    this.elapsedSeconds = 0;
    this.resetVariablesAsSeconds(this.duelDuration, false);
    this.timerChanged.emit([0]);
    this.timeDurationChanged.emit([this.duelDuration]);
    this.alarmRinging = false;
  }

  timerComplete(): void {
    this.timerFinished.emit([true]);
    this.started = false;
  }

  secondElapsed(): void {
    if (!this.started) {
      return;
    }
    if (this.seconds === 0) {
      if (this.minutes === 0) {
        this.timerComplete();
        return;
      }
      this.seconds = 59;
      this.minutes--;
    } else {
      this.seconds--;
    }
    //Here only is launched when seconds changes from 1 to 0.
    if (this.seconds === 0 && this.minutes === 0 && !this.alarmRinging) {
      this.alarmRinging = true;
      this.audioService.playWhistleByTime(4);
      this.pauseTimer();
    }
    this.elapsedSeconds++;
    if (this.seconds % 3 == 0) {
      this.timerChanged.emit([this.elapsedSeconds]);
    } else {
      this.softTimerChanged.emit([this.elapsedSeconds]);
    }
  }

  isWarningTime(): boolean {
    return this.minutes == 0 && this.seconds < 30 && this.seconds > 10;
  }

  isAlmostFinished(): boolean {
    return this.minutes == 0 && this.seconds <= 10;
  }

  isPaused(): boolean {
    return !this.started && this.elapsedSeconds > 0;
  }

  toDoubleDigit(num: number): string {
    const safeNum = Number(num);
    if (Number.isNaN(safeNum)) {
      return '00';
    }
    return safeNum < 10 ? '0' + safeNum : safeNum + '';
  };

  addTime(time: number): void {
    const rawSeconds: number = this.correctSecondsAndMinutes(this.seconds + time, this.minutes);
    this.timeDurationChanged.emit([rawSeconds + this.elapsedSeconds]);
    console.log('rawSeconds', rawSeconds);
    this.alarmRinging = false;
  }

  correctSecondsAndMinutes(seconds: number, minutes: number): number {
    let rawSeconds: number = seconds + minutes * 60;
    if (rawSeconds < 0) {
      rawSeconds = 0;
    }
    this.seconds = rawSeconds % 60;
    this.minutes = Math.floor(rawSeconds / 60);
    if (this.minutes > 20) {
      this.minutes = 20;
    }
    return this.minutes * 60 + this.seconds;
  }

  setMinutesEditable(editable: boolean): void {
    if (this.rbacService.isAllowed(RbacActivity.EDIT_FIGHT_TIME)) {
      if (editable) {
        this.pauseTimer();
      }
      this.minutesEditable = editable && this.editable;
      this.secondsEditable = false;
    }
  }

  setSecondsEditable(editable: boolean): void {
    if (this.rbacService.isAllowed(RbacActivity.EDIT_FIGHT_TIME)) {
      if (editable) {
        this.pauseTimer();
      }
      this.secondsEditable = editable && this.editable;
      this.minutesEditable = false;
    }
  }

  onClick(element: EventTarget | null): void {
    if (!(element instanceof HTMLElement)) {
      return;
    }
    if (this.minutesEditable && !element.classList.contains('timer-edition-minutes')) {
      this.minutesEditable = false;
      this.validateMinutesElement(this.clickedElement);
    }
    if (this.secondsEditable && !element.classList.contains('timer-edition-seconds')) {
      this.secondsEditable = false;
      this.validateSecondsElement(this.clickedElement);
    }
    this.clickedElement = element;
  }

  validateInputMinutes(event: Event): void {
    this.validateMinutesElement(event.target as HTMLInputElement);
  }

  validateMinutesElement(element: HTMLElement): void {
    let inputValue: number = Number((element as HTMLInputElement).value);
    if (Number.isNaN(inputValue)) {
      inputValue = this.minutes;
    } else if (inputValue < 0) {
      inputValue = 0;
    } else if (inputValue > 20) {
      inputValue = 20;
    }
    this.minutes = inputValue;
    this.updateElapsedTime();
  }

  validateInputSeconds(event: Event): void {
    this.validateSecondsElement(event.target as HTMLInputElement);
  }

  validateSecondsElement(element: HTMLElement): void {
    let inputValue: number = Number((element as HTMLInputElement).value);
    if (Number.isNaN(inputValue)) {
      inputValue = this.seconds;
    } else if (inputValue < 0) {
      inputValue = 0;
    } else if (inputValue > 59) {
      inputValue = 59;
    }
    this.seconds = inputValue;
    this.updateElapsedTime();
  }

  updateElapsedTime(): void {
    this.elapsedSeconds = (this.totalTime - this.minutes * 60 - this.seconds);
    this.timerChanged.emit([this.elapsedSeconds]);
  }

  dragEnd($event: CdkDragEnd): void {
    this.timerPosition = $event.source.getFreeDragPosition();
  }
}
