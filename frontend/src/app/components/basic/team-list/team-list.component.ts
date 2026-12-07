import {ChangeDetectionStrategy, Component, Input} from '@angular/core';
import {TeamListData} from "./team-list-data";
import {Team} from "../../../models/team";
import { FilterComponent } from '../filter/filter.component';
import { NgClass } from '@angular/common';
import { TeamCardComponent } from '../../team-card/team-card.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'team-list',
    templateUrl: './team-list.component.html',
    styleUrls: ['./team-list.component.scss'],
    imports: [FilterComponent, NgClass, TeamCardComponent]
})
export class TeamListComponent {

  @Input()
  teamListData: TeamListData;

  @Input()
  minify: boolean = false;

  @Input()
  horizontal: boolean = false;

  @Input()
  grid: boolean = false;

  @Input()
  teamsDragDisabled: Team[] = [];

  filter(filter: string) {
    this.teamListData.filter(filter);
  }

  reset() {
    this.teamListData.filter('');
  }

  public isDragDisabled(team: Team): boolean {
    return this.teamsDragDisabled && this.teamsDragDisabled.includes(team);
  }

}
