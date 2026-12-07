import {ChangeDetectionStrategy, Component, EventEmitter, Input, Output} from '@angular/core';
import {Tournament} from "../../models/tournament";
import {RbacBasedComponent} from "../../components/RbacBasedComponent";
import {RbacService} from "../../services/rbac/rbac.service";
import { TranslocoService, TranslocoDirective, TranslocoPipe } from '@jsverse/transloco';
import {TournamentFormValidationFields} from "../tournament-form/tournament-form-validation-fields";
import { Type, BiitInputTextModule } from "@biit-solutions/wizardry-theme/inputs";
import { FormsModule } from '@angular/forms';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-custom-scores-form',
    templateUrl: './tournament-custom-scores-form.component.html',
    styleUrls: ['./tournament-custom-scores-form.component.scss'],
    imports: [TranslocoDirective, BiitInputTextModule, FormsModule, BiitButtonModule, TranslocoPipe]
})
export class TournamentCustomScoresFormComponent extends RbacBasedComponent {

  @Input()
  tournament: Tournament;
  @Output()
  closed: EventEmitter<void> = new EventEmitter<void>();

  constructor(rbacService: RbacService, public translateService: TranslocoService) {
    super(rbacService);
  }

  protected readonly TournamentFormValidationFields = TournamentFormValidationFields;
  protected readonly Type = Type;
}
