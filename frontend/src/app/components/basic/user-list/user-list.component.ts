import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {UserListData} from "./user-list-data";
import {FilterResetService} from "../../../services/notifications/filter-reset.service";
import {Participant} from "../../../models/participant";
import { FilterComponent } from '../filter/filter.component';
import { UserCardComponent } from '../../user-card/user-card.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'user-list',
    templateUrl: './user-list.component.html',
    styleUrls: ['./user-list.component.scss'],
    imports: [FilterComponent, UserCardComponent]
})
export class UserListComponent implements OnInit {

  @Input()
  userListData: UserListData;

  @Input()
  showAvatars: boolean = false;

  @Input()
  showClubTooltip: boolean = false;

  @Output()
  userSelected: EventEmitter<Participant> = new EventEmitter();

  constructor(private readonly filterResetService: FilterResetService) {
  }

  ngOnInit(): void {
    this.filterResetService.resetFilter.pipe().subscribe((value: boolean): void => {
      if (value) {
        this.filter('');
      }
    });
  }

  filter(filterString: string): void {
    this.userListData.filter(filterString);
  }
}
