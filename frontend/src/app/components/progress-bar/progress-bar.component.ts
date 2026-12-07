import {ChangeDetectionStrategy, Component, Input, OnInit, ViewEncapsulation} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { MatProgressBar } from '@angular/material/progress-bar';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'progress-bar',
    templateUrl: './progress-bar.component.html',
    styleUrls: ['./progress-bar.component.scss'],
    encapsulation: ViewEncapsulation.None,
    imports: [
        MatIcon,
        MatTooltip,
        MatProgressBar,
    ],
})
export class ProgressBarComponent implements OnInit {

  intervalId: ReturnType<typeof setInterval>;

  drawnPercentage: number = 0;

  @Input()
  text: string | undefined = undefined;

  @Input()
  hint: string | undefined = undefined;

  @Input()
  percentage: number = 50;

  @Input()
  barIcon: string = "attack";

  progressInLoading(): void {
    if (this.drawnPercentage === 100) {
      clearInterval(this.intervalId);
    }
  }

  ngOnInit(): void {
    this.intervalId = setInterval((): void => {
      if (this.drawnPercentage < this.percentage) {
        this.drawnPercentage += 1;
      }
    }, 50);
  }

  protected readonly undefined = undefined;
}
