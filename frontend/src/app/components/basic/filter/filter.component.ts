import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Subject} from "rxjs";
import {FilterResetService} from "../../../services/notifications/filter-reset.service";
import {FilterFocusService} from "../../../services/notifications/filter-focus.service";
import { Type, BiitInputTextModule } from "@biit-solutions/wizardry-theme/inputs";
import { TranslocoDirective } from '@jsverse/transloco';
import { FormsModule } from '@angular/forms';
import { BiitIconButtonModule } from '@biit-solutions/wizardry-theme/button';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'filter',
    templateUrl: './filter.component.html',
    styleUrls: ['./filter.component.scss'],
    imports: [TranslocoDirective, BiitInputTextModule, FormsModule, BiitIconButtonModule]
})
export class FilterComponent implements OnInit {

  filterString: string;

  @Output() filterChanged: EventEmitter<string> = new EventEmitter();

  @Input() disabled: boolean;

  @Input() resetValue: Subject<boolean> = new Subject<boolean>();

  constructor(private readonly filterResetService: FilterResetService, private readonly filterFocusService: FilterFocusService) {
  }

  ngOnInit(): void {
    this.resetValue.subscribe((): void => {
      this.reset();
    });
    this.filterResetService.resetFilter.subscribe((): void => {
      this.reset();
    })
  }

  filter(event: Event): void {
    const filter: string = (event.target as HTMLInputElement).value;
    this.filterValue(filter);
  }

  filterValue(filter: string): void {
    this.filterChanged.emit(filter.toLowerCase());
  }

  reset(): void {
    this.filterString = '';
    this.filterChanged.emit(this.filterString);
  }

  focus(): void {
    this.filterFocusService.isFilterActive.next(true);
  }

  focusout(): void {
    this.filterFocusService.isFilterActive.next(false);
  }

  protected readonly Type = Type;
}
