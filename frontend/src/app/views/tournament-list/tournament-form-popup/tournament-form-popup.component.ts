import {ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output} from '@angular/core';
import { TRANSLOCO_SCOPE, TranslocoService, TranslocoDirective } from '@jsverse/transloco';
import {Tournament} from "../../../models/tournament";
import {AuthenticatedUser} from "../../../models/authenticated-user";
import {UserSessionService} from "../../../services/user-session.service";
import {TournamentFormValidationFields} from "../../../forms/tournament-form/tournament-form-validation-fields";
import {RbacActivity} from "../../../services/rbac/rbac.activity";
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { TournamentFormComponent } from '../../../forms/tournament-form/tournament-form.component';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'tournament-form-popup',
    templateUrl: './tournament-form-popup.component.html',
    styleUrls: ['./tournament-form-popup.component.scss'],
    providers: [
        {
            provide: TRANSLOCO_SCOPE,
            multi: true,
            useValue: { scope: '/', alias: 't' }
        }
    ],
    imports: [TranslocoDirective, BiitPopupModule, TournamentFormComponent]
})
export class TournamentFormPopupComponent implements OnInit {
  @Input() tournament: Tournament;
  originalTournament: Tournament;
  @Output() closed: EventEmitter<Tournament> = new EventEmitter<Tournament>();
  @Output() saved: EventEmitter<Tournament> = new EventEmitter<Tournament>();
  @Output() errorEvent: EventEmitter<any> = new EventEmitter<any>();

  protected errors: Map<TournamentFormValidationFields, string> = new Map<TournamentFormValidationFields, string>();
  protected loggedUser: AuthenticatedUser | undefined;

  constructor(protected sessionService: UserSessionService,
              protected transloco: TranslocoService) {
  }

  ngOnInit(): void {
    this.loggedUser = this.sessionService.getUser();
    this.originalTournament = Tournament.clone(this.tournament);
  }

  protected readonly RbacActivity = RbacActivity;
}
