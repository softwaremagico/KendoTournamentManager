import {ChangeDetectionStrategy, Component, OnInit} from '@angular/core';
import {ActivatedRoute} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import { TranslocoService, TranslocoDirective } from '@jsverse/transloco';
import { Type, BiitInputTextModule, BiitRadioButtonModule, BiitDropdownModule } from '@biit-solutions/wizardry-theme/inputs';
import {RoleType} from '../../models/role-type';
import {RegistrationService} from '../../services/registration.service';
import {TypeValidations} from '../../utils/type-validations';
import {
  RegistrationConfiguration,
  RegistrationRequest,
  RegistrationResponse
} from '../../services/models/registration.model';
import { BiitPopupModule } from '@biit-solutions/wizardry-theme/popup';
import { FormsModule } from '@angular/forms';
import { BiitButtonModule } from '@biit-solutions/wizardry-theme/button';
import { DropdownInterfacePipe } from '../../pipes/dropdown-interface-pipe/dropdown-interface.pipe';

@Component({
    changeDetection: ChangeDetectionStrategy.Eager,
    selector: 'app-registration',
    templateUrl: './registration.component.html',
    styleUrls: ['./registration.component.scss'],
    imports: [TranslocoDirective, BiitPopupModule, FormsModule, BiitInputTextModule, BiitRadioButtonModule, BiitDropdownModule, BiitButtonModule, DropdownInterfacePipe]
})
export class RegistrationComponent implements OnInit {
  readonly Type: typeof Type = Type;

  invitation: string = '';
  configuration: RegistrationConfiguration | undefined;
  loading: boolean = true;
  submitting: boolean = false;
  registered: RegistrationResponse | undefined;
  errorMessage: string | undefined;
  validationErrors: string[] = [];

  clubMode: 'existing' | 'new' = 'existing';
  teamMode: 'existing' | 'new' = 'existing';
  selectedClubId: number | undefined;
  selectedRole: RoleType | undefined = RoleType.COMPETITOR;
  clubOptions: { value: string; label: string }[] = [];
  roleOptions: { value: string; label: string }[] = [];
  teamOptions: { value: string; label: string; description?: string; disabled?: boolean }[] = [];
  request: RegistrationRequest = {
    idCard: '', name: '', lastname: '', email: '', phone: '', roles: [RoleType.COMPETITOR]
  };

  constructor(private readonly activatedRoute: ActivatedRoute, private readonly registrationService: RegistrationService,
              private readonly translocoService: TranslocoService) {
  }

  ngOnInit(): void {
    this.activatedRoute.queryParams.subscribe(params => {
      const invitation: string = params['invitation'];
      if (!invitation) {
        this.loading = false;
        this.errorMessage = 'registrationInvalidInvitation';
        return;
      }
      this.invitation = invitation;
      this.loadConfiguration();
    });
  }

  lookupParticipant(): void {
    const idCard = this.request.idCard?.trim();
    if (!idCard || !this.invitation) {
      return;
    }
    const name = this.request.name;
    const lastname = this.request.lastname;
    const clubId = this.selectedClubId;
    const clubMode = this.clubMode;
    this.registrationService.lookupParticipant(this.invitation, idCard).subscribe({
      next: participant => {
        if (this.request.idCard?.trim() !== idCard) {
          return;
        }
        if (participant.name && !name && this.request.name === name) {
          this.request.name = participant.name;
        }
        if (participant.lastname && !lastname && this.request.lastname === lastname) {
          this.request.lastname = participant.lastname;
        }
        if (participant.clubId && !clubId && this.selectedClubId === clubId && this.clubMode === clubMode
          && this.configuration?.clubs.some(club => club.id === participant.clubId)) {
          this.clubMode = 'existing';
          this.onClubChange(String(participant.clubId));
        }
      },
      error: () => {}
    });
  }

  private loadConfiguration(): void {
    this.loading = true;
    this.registrationService.configuration(this.invitation).subscribe(configuration => {
      this.loading = false;
      if (configuration) {
        this.configuration = configuration;
        this.updateClubOptions();
        this.updateRoleOptions();
      } else {
        this.errorMessage = 'registrationError';
      }
    });
  }

  private translate(key: string, params?: Record<string, unknown>): string {
    return String(this.translocoService.translate(key, params));
  }

  private updateClubOptions(): void {
    this.clubOptions = [
      {value: '', label: this.translate('registrationSelectClub')},
      ...(this.configuration?.clubs ?? []).map(club => ({
        value: String(club.id),
        label: (club.city ? `${club.name} (${club.city})` : club.name)
          + (club.pending ? ` — ${this.translate('registrationReviewPending')}` : '')
      }))
    ];
    this.updateTeamOptions();
  }

  private updateRoleOptions(): void {
    this.roleOptions = (this.configuration?.availableRoles ?? []).map(role => ({
      value: role,
      label: this.translate(this.roleKey(role))
    }));
  }

  onClubChange(value: string): void {
    this.selectedClubId = value ? Number(value) : undefined;
  }

  onTeamModeChange(): void {
    this.request.teamPreference = undefined;
  }

  private updateTeamOptions(): void {
    this.teamOptions = [
      {value: '', label: this.translate('registrationSelectTeam')},
      ...(this.configuration?.teams ?? []).map(team => ({
        value: team.name,
        disabled: team.freeSlots <= 0,
        label: team.name,
        description: this.translate('registrationTeamFreeSlots', {slots: team.freeSlots})
      }))
    ];
  }

  roleKey(role: RoleType): string {
    return role.toLowerCase();
  }

  onRoleChange(value: string): void {
    this.selectedRole = RoleType.toArray().find(role => role === value);
    this.request.roles = this.selectedRole ? [this.selectedRole] : [];
    if (this.selectedRole !== RoleType.COMPETITOR) {
      this.request.teamPreference = undefined;
    }
  }

  isRoleSelected(role: RoleType): boolean {
    return this.selectedRole === role;
  }

  isTeamSelectionVisible(): boolean {
    return !!this.configuration?.teamSelectionEnabled && this.selectedRole === RoleType.COMPETITOR;
  }

  isTeamNameTaken(): boolean {
    const name = this.request.teamPreference?.trim().toLocaleLowerCase();
    return !!name && (this.configuration?.takenTeamNames ?? []).some(team => team.trim().toLocaleLowerCase() === name);
  }

  isValid(): boolean {
    const hasClub: boolean = this.clubMode === 'existing' ? this.selectedClubId !== undefined
      : !!(this.request.newClubName?.trim() && this.request.newClubCity?.trim() && this.request.newClubCountry?.trim());
    const email: string | undefined = this.request.email?.trim();
    const phone: string | undefined = this.request.phone?.trim();
    const validEmail: boolean = !email || TypeValidations.isEmail(email);
    const validPhone: boolean = !phone || TypeValidations.isPhoneNumber(phone);
    return !!(this.request.name?.trim() && this.request.lastname?.trim() && this.request.idCard?.trim()
      && this.selectedRole && hasClub && validEmail && validPhone
      && !(this.isTeamSelectionVisible() && this.teamMode === 'new' && this.isTeamNameTaken()));
  }

  submit(): void {
    if (this.submitting) {
      return;
    }
    this.validateRequest();
    if (!this.isValid()) {
      return;
    }
    this.submitting = true;
    this.errorMessage = undefined;
    const pendingClub = this.selectedClub()?.pending ? this.selectedClub() : undefined;
    const newClub = this.clubMode === 'new';
    const request: RegistrationRequest = {
      idCard: this.request.idCard.trim(),
      name: this.request.name.trim(),
      lastname: this.request.lastname.trim(),
      email: this.request.email?.trim() || undefined,
      phone: this.request.phone?.trim() || undefined,
      roles: [this.selectedRole as RoleType],
      clubId: this.clubMode === 'existing' && !pendingClub ? this.selectedClubId : undefined,
      newClubName: newClub ? this.request.newClubName?.trim() : pendingClub?.name,
      newClubCity: newClub ? this.request.newClubCity?.trim() : pendingClub?.city,
      newClubCountry: newClub ? this.request.newClubCountry?.trim() : pendingClub?.country,
      teamPreference: this.isTeamSelectionVisible() ? this.request.teamPreference?.trim() : undefined,
      newTeam: this.isTeamSelectionVisible() && this.teamMode === 'new'
    };
    this.registrationService.register(this.invitation, request).subscribe({
      next: response => {
        this.submitting = false;
        if (response) {
          this.registered = response;
        } else {
          this.errorMessage = 'registrationSubmitError';
        }
      },
      error: error => {
        this.submitting = false;
        this.errorMessage = 'registrationSubmitError';
        if (error instanceof HttpErrorResponse && error.status === 429) {
          this.errorMessage = 'registrationRateLimit';
        } else if (error instanceof HttpErrorResponse && error.status === 409) {
          if (error.error?.code === 'registration_team_name_exists') {
            this.errorMessage = 'registrationTeamNameExists';
          } else if (error.error?.code === 'registration_team_full') {
            this.errorMessage = 'registrationSelectedTeamFull';
          }
        }
      }
    });
  }

  private validateRequest(): void {
    this.validationErrors = [];
    if (!this.request.name?.trim()) this.validationErrors.push(this.translate('name'));
    if (!this.request.lastname?.trim()) this.validationErrors.push(this.translate('lastname'));
    if (!this.request.idCard?.trim()) this.validationErrors.push(this.translate('idCard'));
    if (!this.selectedRole) this.validationErrors.push(this.translate('registrationRoles'));
    this.validateClub();
    this.validateContact();
    if (this.teamMode === 'new' && this.isTeamSelectionVisible() && this.isTeamNameTaken()) {
      this.validationErrors.push(this.translate('registrationTeamNameExists'));
    }
  }

  private validateClub(): void {
    if (this.clubMode === 'existing' && this.selectedClubId === undefined) {
      this.validationErrors.push(this.translate('registrationSelectClub'));
    }
    if (this.clubMode === 'new') {
      if (!this.request.newClubName?.trim()) this.validationErrors.push(this.translate('registrationNewClubName'));
      if (!this.request.newClubCity?.trim()) this.validationErrors.push(this.translate('city'));
      if (!this.request.newClubCountry?.trim()) this.validationErrors.push(this.translate('country'));
    }
  }

  private validateContact(): void {
    if (this.request.email?.trim() && !TypeValidations.isEmail(this.request.email.trim())) {
      this.validationErrors.push(this.translate('registrationInvalidEmail'));
    }
    if (this.request.phone?.trim() && !TypeValidations.isPhoneNumber(this.request.phone.trim())) {
      this.validationErrors.push(this.translate('registrationInvalidPhone'));
    }
  }

  private selectedClub() {
    return this.configuration?.clubs.find(club => club.id === this.selectedClubId);
  }
}
