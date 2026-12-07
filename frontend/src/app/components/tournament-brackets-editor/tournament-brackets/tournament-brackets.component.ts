import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import {Group} from "../../../models/group";
import {GroupsUpdatedService} from "./groups-updated.service";
import {Tournament} from "../../../models/tournament";
import {BracketsMeasures} from "./brackets-measures";
import { GroupContainerComponent } from './group-container/group-container.component';
import { ShiaijoComponent } from './shiaijo/shiaijo.component';
import { NgStyle } from '@angular/common';
import { ArrowsComponent } from './arrows/arrows.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-brackets',
    templateUrl: './tournament-brackets.component.html',
    styleUrls: ['./tournament-brackets.component.scss'],
    imports: [GroupContainerComponent, ShiaijoComponent, NgStyle, ArrowsComponent]
})
export class TournamentBracketsComponent implements OnInit {

  @Input()
  tournament: Tournament;

  @Input()
  droppingDisabled: boolean;

  @Input()
  selectedGroup: Group;

  @Output()
  elementClicked: EventEmitter<Group> = new EventEmitter<Group>();

  numberOfWinnersFirstLevel: number;

  totalTeams: number;

  relations: Map<number, { src: number, dest: number, winner: number }[]>;

  shiaijosByLevel: Map<number, number[]> = new Map();

  groupsByLevel: Map<number, Group[]> = new Map();

  readonly levelSeparation: number = BracketsMeasures.levelSeparation(this.groupsByLevel.get(0)?.length);


  constructor(private readonly groupsUpdatedService: GroupsUpdatedService) {
  }

  ngOnInit(): void {
    this.updateShiaijos();
    this.groupsUpdatedService.areRelationsUpdated.subscribe((_relations: Map<number, {
      src: number,
      dest: number,
      winner: number,
    }[]>): void => {
      this.relations = _relations;
      this.numberOfWinnersFirstLevel = 0;
      _relations.forEach((value: {
        src: number,
        dest: number,
        winner: number,
      }[], key: number): void => {
        value.forEach(value1 => {
          this.numberOfWinnersFirstLevel = Math.max(this.numberOfWinnersFirstLevel, value1.winner + 1);
        });
      });
    });
    this.groupsUpdatedService.areGroupsUpdated.subscribe((_groups: Group[]): void => {
      this.groupsByLevel = TournamentBracketsComponent.convert(_groups);
    })
  }

  private updateShiaijos(): void {
    this.groupsUpdatedService.areGroupsUpdated.subscribe((_groups: Group[]): void => {
      this.groupsByLevel = TournamentBracketsComponent.convert(_groups);
      this.shiaijosByLevel = this.getShiaijos();
    });
  }

  public static convert(groups: Group[]): Map<number, Group[]> {
    const groupsByLevel: Map<number, Group[]> = new Map();
    if (groups) {
      for (const group of groups) {
        if (group.level !== undefined) {
          if (!groupsByLevel.get(group.level)) {
            groupsByLevel.set(group.level, []);
          }
          groupsByLevel.get(group.level)?.push(group);
        }
      }
    }
    return groupsByLevel;
  }

  getGroupHigh(level: number, index: number): number {
    const levelGroups = this.groupsByLevel?.get(level);
    if (levelGroups?.[index]) {
      const estimatedTeams: number = Math.ceil(this.totalTeams / this.groupsByLevel.get(0)!.length);
      let teams: number = -1;
      for (const i of levelGroups.keys()) {
        if (levelGroups[i].teams.length > teams) {
          teams = levelGroups[i].teams.length;
        }
      }

      if (level == 0 && Math.max(estimatedTeams, teams) > 1) {
        return Math.max(estimatedTeams, teams) * BracketsMeasures.TEAM_GROUP_HIGH;
      } else if (teams && teams > 1) {
        return teams * BracketsMeasures.TEAM_GROUP_HIGH;
      }
    }
    return BracketsMeasures.GROUP_HIGH;
  }

  private getLevelWithMostGroups(groupsByLevel: Map<number, Group[]>): number {
    return [...groupsByLevel.entries()]
      .sort(([levelA], [levelB]): number => levelA - levelB)
      .reduce((levelWithMostGroups: number, [level, groups]: [number, Group[]]): number =>
        groups.length > (groupsByLevel.get(levelWithMostGroups)?.length ?? 0) ? level : levelWithMostGroups, 0);
  }

  private getSmallLevelTopSeparation(level: number, group: number, groupsByLevel: Map<number, Group[]>,
                                     levelWithMostGroups: number): number {
    const groupsAtMaxLevel: number = groupsByLevel.get(levelWithMostGroups)!.length;
    const totalHeight: number = groupsAtMaxLevel * this.getGroupHigh(levelWithMostGroups, group)
      + (groupsAtMaxLevel - 1) * BracketsMeasures.GROUP_SEPARATION;
    const portion: number = totalHeight / groupsByLevel.get(level)!.length;
    // First group has no separation with top.
    return group === 0 ? (portion / 2) - (this.getGroupHigh(level, group) / 2) : portion;
  }

  /**
   * Se pasa como @Input a los componentes hijos del árbol; debe conservar la
   * instancia que contiene los helpers privados aunque se invoque desde otro this.
   */
  readonly getGroupTopSeparation = (level: number, group: number, groupsByLevel: Map<number, Group[]> | null): number => {
    if (!groupsByLevel || groupsByLevel.size === 0) {
      return 0;
    }
    const levelWithMostGroups: number = this.getLevelWithMostGroups(groupsByLevel);
    if (level === levelWithMostGroups
      || groupsByLevel.get(levelWithMostGroups)?.length === groupsByLevel.get(level)?.length) {
      if (group === 0) {
        // First group has no margin. Only difference on size of groups.
        const separation: number = level !== 0 && (groupsByLevel.get(level)!.length > groupsByLevel.get(0)!.length)
          ? BracketsMeasures.GROUP_SEPARATION : 0;
        return separation + (this.getGroupHigh(levelWithMostGroups, group) - this.getGroupHigh(level, group)) / 2;
      }
      return BracketsMeasures.GROUP_SEPARATION + this.getGroupHigh(levelWithMostGroups, group);
    }
    return this.getSmallLevelTopSeparation(level, group, groupsByLevel, levelWithMostGroups);
  };

  getGroupYCoordinate(level: number, group: number): number {
    let y: number = 0;
    for (let i = 0; i <= group; i++) {
      if (i > 0) {
        //Add previous group high
        y += this.getGroupHigh(level, i - 1);
      }
      //Add separation between groups.
      y += this.getGroupTopSeparation(level, i, this.groupsByLevel);
    }
    return y;
  }

  getGroupLeftSeparation(level: number, group: number): number {
    //included on arrow div.
    return 0;
  }

  getLevelSeparation(): number {
    return BracketsMeasures.levelSeparation(this.groupsByLevel.get(0)?.length);
  }

  getShiaijos(): Map<number, number[]> {
    const shiaijosByLevel: Map<number, number[]> = new Map();
    for (let key of this.groupsByLevel.keys()) {
      shiaijosByLevel.set(key, []);
      if (!this.tournament.shiaijos || this.groupsByLevel.get(key)?.length! <= 1) {
        shiaijosByLevel.set(key, [...new Array(0).keys()]);
      } else {
        shiaijosByLevel.set(key, [...new Array(Math.min(this.tournament.shiaijos - 1, (this.groupsByLevel.get(key)?.length! - 1))).keys()]);
      }
    }
    return shiaijosByLevel;
  }

  getGroupsInShiaijo(shiaijo: number, level: number): Group[] {
    if (this.groupsByLevel.get(level)) {
      return this.groupsByLevel.get(level)!.filter((_group: Group): boolean => _group.shiaijo == shiaijo);
    }
    return [];
  }

  isSelected(group: Group) {
    this.elementClicked.emit(group);
  }
}
