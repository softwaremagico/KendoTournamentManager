import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output} from '@angular/core';
import {Tournament} from "../../models/tournament";
import {RoleType} from "../../models/role-type";
import { BiitCheckboxModule } from '@biit-solutions/wizardry-theme/inputs';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'role-selector',
    templateUrl: './role-selector.component.html',
    styleUrls: ['./role-selector.component.scss'],
    imports: [BiitCheckboxModule, BiitButtonModule, TranslocoPipe]
})
export class RoleSelectorComponent {

  @Input()
  tournament: Tournament;

  roles: RoleType[] = [];

  @Output()
  closed: EventEmitter<{ tournament: Tournament, roles: RoleType[], newOnes: boolean }> = new EventEmitter<{
    tournament: Tournament,
    roles: RoleType[],
    newOnes: boolean
  }>();

  roleTypes: RoleType[] = RoleType.toArray();

  constructor() {
  }

  setRoles(newOnes: boolean): void {
    this.closed.emit({tournament: this.tournament, roles: this.roles, newOnes: newOnes})
  }

  closeDialog(): void {
    this.closed.emit();
  }

  select(roleType: RoleType): void {
    this.roles.push(roleType);
  }

  deselect(roleType: RoleType): void {
    this.roles = this.roles.filter((item: RoleType): boolean => item !== roleType);
  }
}
