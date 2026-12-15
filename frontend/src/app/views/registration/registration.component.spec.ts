import type { Mock, MockedObject } from "vitest";
import { ActivatedRoute } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { of, Subject, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { RoleType } from '../../models/role-type';
import { RegistrationService } from '../../services/registration.service';
import { RegistrationConfiguration, RegistrationRequest, RegistrationResponse } from '../../services/models/registration.model';
import { RegistrationComponent } from './registration.component';

describe('RegistrationComponent', () => {
    let component: RegistrationComponent;
    let route: MockedObject<ActivatedRoute>;
    let registrationService: MockedObject<RegistrationService>;
    let translocoService: MockedObject<TranslocoService>;

    const configuration: RegistrationConfiguration = {
        tournamentName: 'Open Cup',
        teamSize: 3,
        teamSelectionEnabled: true,
        clubs: [{ id: 7, name: 'Kendo Club', city: 'Barcelona', country: 'Spain' }],
        availableRoles: [RoleType.COMPETITOR, RoleType.REFEREE]
    };

    function createComponent(invitation: string | undefined): void {
        route = {
            queryParams: of({ invitation })
        } as unknown as MockedObject<ActivatedRoute>;
        registrationService = {
            configuration: vi.fn().mockName("RegistrationService.configuration"),
            register: vi.fn().mockName("RegistrationService.register"),
            lookupParticipant: vi.fn().mockName("RegistrationService.lookupParticipant")
        } as unknown as MockedObject<RegistrationService>;
        translocoService = {
            translate: vi.fn().mockName("TranslocoService.translate")
        } as unknown as MockedObject<TranslocoService>;
        (translocoService.translate as Mock).mockImplementation((key: string) => key);
        component = new RegistrationComponent(route, registrationService, translocoService);
    }

    function fillRequiredFields(): void {
        component.request.name = 'Aki';
        component.request.lastname = 'Takeshi';
        component.request.idCard = '12345678Z';
        component.selectedClubId = 7;
    }

    function response(roles: RoleType[]): RegistrationResponse {
        return {
            name: 'Aki', lastname: 'Takeshi', roles, existingParticipant: false, pendingReview: false
        };
    }

    it('fills participant data and the existing club', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        registrationService.lookupParticipant.mockReturnValue(of({ name: 'Aki', lastname: 'Takeshi', clubId: 7 }));
        component.ngOnInit();
        component.request.idCard = '123';
        component.lookupParticipant();
        expect(component.request.name).toBe('Aki');
        expect(component.request.lastname).toBe('Takeshi');
        expect(component.selectedClubId).toBe(7);
    });

    it('ignores a lookup for an outdated DNI', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        const result = new Subject<{
            name?: string;
            lastname?: string;
            clubId?: number;
        }>();
        registrationService.lookupParticipant.mockReturnValue(result);
        component.ngOnInit();
        component.request.idCard = 'first';
        component.lookupParticipant();
        component.request.idCard = 'second';
        result.next({ name: 'Old', lastname: 'Name', clubId: 7 });
        expect(component.request.name).toBe('');
        expect(component.selectedClubId).toBeUndefined();
    });

    it('loads the public configuration, defaults to competitor and offers only the two public roles', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));

        component.ngOnInit();

        expect(registrationService.configuration).toHaveBeenCalledTimes(1);

        expect(registrationService.configuration).toHaveBeenCalledWith('jwt.invitation');
        expect(component.configuration).toBe(configuration);
        expect(component.loading).toBe(false);
        expect(component.selectedRole).toBe(RoleType.COMPETITOR);
        expect(component.request.roles).toEqual([RoleType.COMPETITOR]);
        expect(component.roleOptions).toEqual([
            { value: 'COMPETITOR', label: 'competitor' },
            { value: 'REFEREE', label: 'referee' }
        ]);
    });

    it('shows full teams as disabled and allows teams with available slots', () => {
        const withTeams: RegistrationConfiguration = {
            ...configuration,
            teams: [{ name: 'Club Team', freeSlots: 2, pending: true }, { name: 'Full Team', freeSlots: 0, pending: true }],
            clubs: [
                { id: 7, name: 'Kendo Club', teams: [
                        { name: 'Club Team', freeSlots: 2, pending: true }, { name: 'Full Team', freeSlots: 0, pending: true }
                    ] },
                { id: 8, name: 'Other Club', teams: [{ name: 'Other Team', freeSlots: 1 }] }
            ]
        };
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(withTeams));
        component.ngOnInit();

        expect(component.teamOptions.map(option => option.value)).toEqual(['', 'Club Team', 'Full Team']);
        expect(component.teamOptions[1].disabled).toBe(false);
        expect(component.teamOptions[2].disabled).toBe(true);
        expect(component.teamOptions[1].label).toBe('Club Team');
        expect(component.teamOptions[1].description).toBe('registrationTeamFreeSlots');
        expect(component.teamOptions[2].label).toBe('Full Team');
        expect(component.teamOptions[2].description).toBe('registrationTeamFreeSlots');
        expect(component.request.teamPreference).toBeUndefined();

        component.request.teamPreference = 'Club Team';
        component.onClubChange('8');
        expect(component.teamOptions.map(option => option.value)).toEqual(['', 'Club Team', 'Full Team']);
        expect(component.request.teamPreference).toBe('Club Team');
    });

    it('rejects duplicate new team names ignoring case and whitespace', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of({ ...configuration, takenTeamNames: ['Existing Team'] }));
        component.ngOnInit();
        fillRequiredFields();
        component.teamMode = 'new';
        component.request.teamPreference = ' existing TEAM ';
        expect(component.isTeamNameTaken()).toBe(true);
        expect(component.isValid()).toBe(false);
        component.teamMode = 'existing';
        expect(component.isValid()).toBe(true);
    });

    it('reports missing fields when submitting instead of sending the request', () => {
        createComponent('jwt.invitation');
        component.submit();
        expect(component.validationErrors).toContain('name');
        expect(component.validationErrors).toContain('lastname');
        expect(component.validationErrors).toContain('idCard');
        expect(component.validationErrors).toContain('registrationSelectClub');
        expect(registrationService.register).not.toHaveBeenCalled();
    });

    it('clears the team preference when switching team modes, but not club modes', () => {
        createComponent('jwt.invitation');
        component.request.teamPreference = 'Existing Team';
        component.teamMode = 'new';
        component.onTeamModeChange();
        expect(component.request.teamPreference).toBeUndefined();
        component.request.teamPreference = 'Proposed Team';
        component.clubMode = 'new';
        expect(component.teamMode).toBe('new');
        expect(component.request.teamPreference).toBe('Proposed Team');
        component.clubMode = 'existing';
        expect(component.teamMode).toBe('new');
    });

    it('submits a selected pending club as a proposal without a persisted club id', () => {
        const pendingClub: RegistrationConfiguration = { ...configuration, teams: [{ name: 'Sakura A', freeSlots: 1, pending: true }], clubs: [{
                    id: -1, pending: true, name: 'Sakura', city: 'Madrid', country: 'Spain',
                    teams: [{ name: 'Sakura A', freeSlots: 1, pending: true }]
                }] };
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(pendingClub));
        component.ngOnInit();
        fillRequiredFields();
        component.onClubChange('-1');
        expect(component.teamOptions[1].value).toBe('Sakura A');
        component.request.teamPreference = 'Sakura A';
        registrationService.register.mockReturnValue(of(response([RoleType.COMPETITOR])));
        component.submit();
        const request = vi.mocked(registrationService.register).mock.lastCall![1];
        expect(request.clubId).toBeUndefined();
        expect(request.newClubName).toBe('Sakura');
        expect(request.newClubCity).toBe('Madrid');
        expect(request.newClubCountry).toBe('Spain');
        expect(request.teamPreference).toBe('Sakura A');
    });

    it('shows an error when the invitation cannot be resolved', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(undefined as unknown as RegistrationConfiguration));

        component.ngOnInit();

        expect(component.loading).toBe(false);
        expect(component.errorMessage).toBe('registrationError');
    });

    it('does not call the backend when the invitation is missing', () => {
        createComponent(undefined);

        component.ngOnInit();

        expect(registrationService.configuration).not.toHaveBeenCalled();
        expect(component.errorMessage).toBe('registrationInvalidInvitation');
    });

    it('uses lowercase translation keys for roles', () => {
        createComponent('jwt.invitation');

        expect(component.roleKey(RoleType.COMPETITOR)).toBe('competitor');
    });

    it('keeps a single role and clears the team preference when it is not competitor', () => {
        createComponent('jwt.invitation');

        component.onRoleChange(RoleType.REFEREE);
        expect(component.request.roles).toEqual([RoleType.REFEREE]);
        expect(component.isRoleSelected(RoleType.REFEREE)).toBe(true);
        expect(component.isRoleSelected(RoleType.COMPETITOR)).toBe(false);

        component.request.teamPreference = 'Team A';
        component.onRoleChange(RoleType.REFEREE);
        expect(component.request.teamPreference).toBeUndefined();
        expect(component.request.roles).toEqual([RoleType.REFEREE]);
    });

    it('shows the team field only for competitors when team selection is enabled', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();

        expect(component.selectedRole).toBe(RoleType.COMPETITOR);
        expect(component.isTeamSelectionVisible()).toBe(true);

        component.onRoleChange(RoleType.REFEREE);
        expect(component.isTeamSelectionVisible()).toBe(false);

        component.configuration = { ...configuration, teamSelectionEnabled: false };
        component.onRoleChange(RoleType.COMPETITOR);
        expect(component.isTeamSelectionVisible()).toBe(false);
    });

    it('submits only public registration fields with the selected club', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();

        fillRequiredFields();
        component.request.email = 'aki@example.com';
        component.request.phone = '+34 600 123 456';
        component.onRoleChange(RoleType.COMPETITOR);
        component.request.teamPreference = 'Team A';
        registrationService.register.mockReturnValue(of(response([RoleType.COMPETITOR])));

        component.submit();

        const request: RegistrationRequest = vi.mocked(registrationService.register).mock.lastCall![1];
        expect(vi.mocked(registrationService.register).mock.lastCall![0]).toBe('jwt.invitation');
        expect(request).toEqual(expect.objectContaining({
            idCard: '12345678Z', name: 'Aki', lastname: 'Takeshi', clubId: 7,
            email: 'aki@example.com', phone: '+34 600 123 456',
            roles: [RoleType.COMPETITOR], teamPreference: 'Team A'
        }));
        expect(request.newClubName).toBeUndefined();
        expect((request as unknown as {
            password?: string;
        }).password).toBeUndefined();
        expect(component.registered?.name).toBe('Aki');
    });

    it('accepts empty optional contact fields and rejects invalid ones', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();
        fillRequiredFields();

        component.request.email = ' ';
        component.request.phone = '';
        expect(component.isValid()).toBe(true);

        component.request.email = 'bad-email';
        expect(component.isValid()).toBe(false);
        component.request.email = 'aki@example.com';
        component.request.phone = 'bad-phone';
        expect(component.isValid()).toBe(false);
    });

    it('reports that the requested team has filled up during submission', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();
        fillRequiredFields();
        registrationService.register.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409, error: { code: 'registration_team_full' }
        })));

        component.submit();

        expect(component.errorMessage).toBe('registrationSelectedTeamFull');
        expect(component.submitting).toBe(false);
    });

    it('submits a new club with trimmed fields', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();

        fillRequiredFields();
        component.clubMode = 'new';
        component.request.newClubName = '  New Club  ';
        component.request.newClubCity = '  Madrid  ';
        component.request.newClubCountry = '  Spain  ';
        component.onRoleChange(RoleType.REFEREE);
        registrationService.register.mockReturnValue(of({
            ...response([RoleType.REFEREE]), existingParticipant: true, pendingReview: true
        }));

        component.submit();

        const request: RegistrationRequest = vi.mocked(registrationService.register).mock.lastCall![1];
        expect(request.clubId).toBeUndefined();
        expect(request.newClubName).toBe('New Club');
        expect(request.newClubCity).toBe('Madrid');
        expect(request.newClubCountry).toBe('Spain');
        expect(component.registered?.pendingReview).toBe(true);
    });

    it('omits team preference when team selection is disabled', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of({ ...configuration, teamSelectionEnabled: false }));
        component.ngOnInit();

        fillRequiredFields();
        component.onRoleChange(RoleType.COMPETITOR);
        component.request.teamPreference = 'Team A';
        registrationService.register.mockReturnValue(of(response([RoleType.COMPETITOR])));

        component.submit();

        const request: RegistrationRequest = vi.mocked(registrationService.register).mock.lastCall![1];
        expect(request.teamPreference).toBeUndefined();
    });

    it('omits team preference when the selected role is not competitor', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();

        fillRequiredFields();
        component.onRoleChange(RoleType.COMPETITOR);
        component.request.teamPreference = 'Team A';
        component.onRoleChange(RoleType.REFEREE);
        registrationService.register.mockReturnValue(of(response([RoleType.REFEREE])));

        component.submit();

        const request: RegistrationRequest = vi.mocked(registrationService.register).mock.lastCall![1];
        expect(request.teamPreference).toBeUndefined();
    });

    it('shows an error when registration fails', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();

        fillRequiredFields();
        component.onRoleChange(RoleType.COMPETITOR);
        registrationService.register.mockReturnValue(of(undefined as unknown as RegistrationResponse));

        component.submit();

        expect(component.errorMessage).toBe('registrationSubmitError');
        expect(component.submitting).toBe(false);
        expect(component.registered).toBeUndefined();
    });

    it('does not submit an incomplete form or a second submission', () => {
        createComponent('jwt.invitation');
        registrationService.configuration.mockReturnValue(of(configuration));
        component.ngOnInit();

        component.submit();
        expect(registrationService.register).not.toHaveBeenCalled();

        fillRequiredFields();
        component.onRoleChange(RoleType.COMPETITOR);
        const responseSubject: Subject<RegistrationResponse> = new Subject<RegistrationResponse>();
        registrationService.register.mockReturnValue(responseSubject);
        component.submit();
        component.submit();

        expect(registrationService.register).toHaveBeenCalledTimes(1);
    });

    it('requires a club when using the new-club form', () => {
        createComponent('jwt.invitation');

        component.request.name = 'Aki';
        component.request.lastname = 'Takeshi';
        component.request.idCard = '12345678Z';
        component.onRoleChange(RoleType.COMPETITOR);
        component.clubMode = 'new';

        expect(component.isValid()).toBe(false);
        component.request.newClubName = 'New Club';
        component.request.newClubCity = 'Madrid';
        component.request.newClubCountry = 'Spain';
        expect(component.isValid()).toBe(true);
    });
});
