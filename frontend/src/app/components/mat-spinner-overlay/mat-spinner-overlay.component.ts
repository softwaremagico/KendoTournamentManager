import {ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnInit} from '@angular/core';
import { ProgressSpinnerMode, MatProgressSpinner } from "@angular/material/progress-spinner";
import {SystemOverloadService} from "../../services/notifications/system-overload.service";
import {KendoComponent} from "../kendo-component";
import {takeUntil} from "rxjs";
import {ThemePalette} from "@angular/material/core";
import { NgTemplateOutlet } from '@angular/common';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'spinner-overlay',
    templateUrl: './mat-spinner-overlay.component.html',
    styleUrls: ['./mat-spinner-overlay.component.scss'],
    imports: [NgTemplateOutlet, MatProgressSpinner]
})
export class MatSpinnerOverlayComponent extends KendoComponent implements OnInit {

  @Input() value: number = 100;
  @Input() diameter: number = 100;
  @Input() mode: ProgressSpinnerMode = 'indeterminate';
  @Input() strokeWidth: number = 10;
  @Input() overlay: boolean = false;
  @Input() color: ThemePalette = "primary";

  showSpinner: boolean = false;
  waitBigOperation: boolean = false;

  constructor(private readonly systemOverloadService: SystemOverloadService, private readonly changeDetectorRef: ChangeDetectorRef) {
    super();
  }

  ngOnInit(): void {
    this.systemOverloadService.isBusy.pipe(takeUntil(this.destroySubject)).subscribe((busy: boolean): void => {
      this.showSpinner = busy;
      this.changeDetectorRef.detectChanges();
    });
    this.systemOverloadService.isTransactionalBusy.pipe(takeUntil(this.destroySubject)).subscribe((busy: boolean): void => {
      this.waitBigOperation = busy;
      this.changeDetectorRef.detectChanges();
    });
  }
}
