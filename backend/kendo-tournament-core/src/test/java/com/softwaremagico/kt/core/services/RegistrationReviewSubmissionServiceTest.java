package com.softwaremagico.kt.core.services;

/*-
 * #%L
 * Kendo Tournament Manager (Core)
 * %%
 * Copyright (C) 2021 - 2026 SoftwareMagico
 * %%
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 * #L%
 */

import com.softwaremagico.kt.core.controller.models.RegistrationRequestDTO;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamFullException;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamNameExistsException;
import com.softwaremagico.kt.core.providers.ClubProvider;
import com.softwaremagico.kt.core.providers.TeamProvider;
import com.softwaremagico.kt.core.providers.TournamentExtraPropertyProvider;
import com.softwaremagico.kt.persistence.entities.Club;
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.repositories.RegistrationReviewRepository;
import com.softwaremagico.kt.persistence.repositories.TournamentRepository;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import com.softwaremagico.kt.persistence.values.TournamentType;
import java.util.List;
import java.util.Optional;
import org.mockito.Mockito;
import org.testng.Assert;
import org.testng.annotations.AfterMethod;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

@Test(groups = "registrationTeamServiceTests")
public class RegistrationReviewSubmissionServiceTest {
    private RegistrationReviewRepository reviews;
    private TournamentRepository tournaments;
    private ClubProvider clubs;
    private TeamProvider teams;
    private TournamentExtraPropertyProvider tournamentExtraPropertyProvider;
    private RegistrationReviewSubmissionService service;
    private Tournament tournament;

    @BeforeMethod
    public void setUp() {
        TenantContext.setTenantId(1);
        reviews = Mockito.mock(RegistrationReviewRepository.class);
        tournaments = Mockito.mock(TournamentRepository.class);
        clubs = Mockito.mock(ClubProvider.class);
        teams = Mockito.mock(TeamProvider.class);
        tournamentExtraPropertyProvider = Mockito.mock(TournamentExtraPropertyProvider.class);
        service = new RegistrationReviewSubmissionService(reviews, tournaments, clubs, teams, tournamentExtraPropertyProvider);
        tournament = new Tournament("Cup", 1, 2, TournamentType.LEAGUE, "editor");
        tournament.setId(7);
        Mockito.when(tournaments.findForRegistrationUpdate(7, 1)).thenReturn(Optional.of(tournament));
        Mockito.when(clubs.get(4)).thenReturn(Optional.of(new Club("Club", "Spain", "Madrid")));
        Mockito.when(reviews.save(Mockito.any())).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @AfterMethod(alwaysRun = true)
    public void clearTenant() {
        TenantContext.clear();
    }

    @Test
    public void ignoresTeamPreferenceWhenTeamSelectionIsDisabled() {
        Mockito.when(tournamentExtraPropertyProvider.getByTournamentAndProperty(tournament,
                com.softwaremagico.kt.persistence.values.TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION))
                .thenReturn(new com.softwaremagico.kt.persistence.entities.TournamentExtraProperty(tournament,
                        com.softwaremagico.kt.persistence.values.TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION, "false"));

        final RegistrationRequestDTO request = request();
        request.setRoles(List.of(RoleType.COMPETITOR));
        request.setTeamPreference("Existing Team");

        final RegistrationReview review = service.submit(7, request, 1);

        Assert.assertNull(review.getTeamPreference());
        Assert.assertNull(review.getReservedTeam());
    }

    @Test
    public void ignoresTeamPreferenceForIndividualTournament() {
        tournament.setTeamSize(1);
        final RegistrationReview review = service.submit(7, request(), 1);
        Assert.assertNull(review.getTeamPreference());
        Assert.assertNull(review.getReservedTeam());
    }

    @Test
    public void storesPendingWithoutCreatingParticipantOrTeam() {
        final RegistrationRequestDTO request = request();
        request.setEmail("ada@example.com");
        request.setPhone("+34 600 123 456");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of());
        final RegistrationReview review = service.submit(7, request, 1);
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.PENDING);
        Assert.assertEquals(review.getIdCard(), "1234");
        Assert.assertEquals(review.getTeamPreference(), "Team A");
        Assert.assertEquals(review.getContactEmail(), "ada@example.com");
        Assert.assertEquals(review.getContactPhone(), "+34 600 123 456");
        Mockito.verify(reviews).save(review);
        Mockito.verify(teams, Mockito.never()).save(Mockito.any(Team.class));
    }

    @Test
    public void rejectsRevokedInvitationUnderTournamentLock() {
        tournament.setRegistrationVersion(2);
        Assert.expectThrows(com.softwaremagico.kt.core.exceptions.ValidateBadRequestException.class,
                () -> service.submit(7, request(), 1));
        Mockito.verify(reviews, Mockito.never()).save(Mockito.any(RegistrationReview.class));
    }

    @Test
    public void rejectsMissingOrMultipleRolesWithoutSavingReview() {
        final RegistrationRequestDTO request = request();
        request.setRoles(null);
        Assert.expectThrows(com.softwaremagico.kt.core.exceptions.ValidateBadRequestException.class,
                () -> service.submit(7, request, 1));
        request.setRoles(List.of());
        Assert.expectThrows(com.softwaremagico.kt.core.exceptions.ValidateBadRequestException.class,
                () -> service.submit(7, request, 1));
        request.setRoles(List.of(RoleType.COMPETITOR, RoleType.REFEREE));
        Assert.expectThrows(com.softwaremagico.kt.core.exceptions.ValidateBadRequestException.class,
                () -> service.submit(7, request, 1));
        Mockito.verify(reviews, Mockito.never()).save(Mockito.any(RegistrationReview.class));
    }

    @Test
    public void storesOptionalContactAsNullWhenBlank() {
        final RegistrationRequestDTO request = request();
        request.setEmail("   ");
        request.setPhone("");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of());

        final RegistrationReview review = service.submit(7, request, 1);

        Assert.assertNull(review.getContactEmail());
        Assert.assertNull(review.getContactPhone());
    }

    @Test(expectedExceptions = com.softwaremagico.kt.core.exceptions.ValidateBadRequestException.class)
    public void rejectsInvalidContactEmail() {
        final RegistrationRequestDTO request = request();
        request.setEmail("not-an-email");
        service.submit(7, request, 1);
    }

    @Test(expectedExceptions = com.softwaremagico.kt.core.exceptions.ValidateBadRequestException.class)
    public void rejectsInvalidContactPhone() {
        final RegistrationRequestDTO request = request();
        request.setPhone("abc123");
        service.submit(7, request, 1);
    }

    @Test
    public void storesProposedClubWithoutCreatingIt() {
        final RegistrationRequestDTO request = request();
        request.setClubId(null);
        request.setNewClubName("Proposed Club");
        request.setNewClubCity("Madrid");
        request.setNewClubCountry("Spain");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of());

        final RegistrationReview review = service.submit(7, request, 1);

        Assert.assertNull(review.getClub());
        Assert.assertEquals(review.getNewClubName(), "Proposed Club");
        Assert.assertEquals(review.getNewClubCity(), "Madrid");
        Assert.assertEquals(review.getNewClubCountry(), "Spain");
        Mockito.verifyNoInteractions(clubs);
    }

    @Test
    public void rejectsDuplicateNewTeamNameUnderTournamentLock() {
        final RegistrationRequestDTO request = request();
        request.setNewTeam(true);
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of(new Team("team a", tournament)));
        Assert.expectThrows(RegistrationTeamNameExistsException.class, () -> service.submit(7, request, 1));
        Mockito.verify(reviews, Mockito.never()).save(Mockito.any());
    }

    @Test
    public void rejectsDuplicatePendingNewTeamName() {
        final RegistrationRequestDTO request = request();
        request.setNewTeam(true);
        final RegistrationReview pending = new RegistrationReview();
        pending.setRequestedRole(RoleType.COMPETITOR);
        pending.setTeamPreference(" team a ");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of());
        Mockito.when(reviews.findByTenantIdAndTournamentAndStatus(1, tournament, RegistrationReviewStatus.PENDING))
                .thenReturn(List.of(pending));
        Assert.expectThrows(RegistrationTeamNameExistsException.class, () -> service.submit(7, request, 1));
    }

    @Test
    public void rejectsFullProposedTeamIncludingPendingRequests() {
        final RegistrationReview first = new RegistrationReview();
        first.setRequestedRole(RoleType.COMPETITOR);
        first.setTeamPreference("team a");
        final RegistrationReview second = new RegistrationReview();
        second.setRequestedRole(RoleType.COMPETITOR);
        second.setTeamPreference("Team A");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of());
        Mockito.when(reviews.findByTenantIdAndTournamentAndStatus(1, tournament, RegistrationReviewStatus.PENDING))
                .thenReturn(List.of(first, second));
        Assert.expectThrows(RegistrationTeamFullException.class, () -> service.submit(7, request(), 1));
        Mockito.verify(reviews, Mockito.never()).save(Mockito.any());
    }

    @Test
    public void rejectsExistingFullTeamEvenWhenNameDiffersByCase() {
        final Team team = new Team("team a", tournament);
        team.addMember(new com.softwaremagico.kt.persistence.entities.Participant());
        team.addMember(new com.softwaremagico.kt.persistence.entities.Participant());
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of(team));
        Assert.expectThrows(RegistrationTeamFullException.class, () -> service.submit(7, request(), 1));
        Mockito.verify(reviews, Mockito.never()).save(Mockito.any());
    }

    @Test
    public void rejectsLastSlotAlreadyReservedForExistingTeam() {
        final Team team = new Team("Team A", tournament);
        team.addMember(new com.softwaremagico.kt.persistence.entities.Participant());
        final RegistrationReview pending = new RegistrationReview();
        pending.setRequestedRole(RoleType.COMPETITOR);
        pending.setTeamPreference("Team A");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of(team));
        Mockito.when(reviews.findByTenantIdAndTournamentAndStatus(1, tournament, RegistrationReviewStatus.PENDING))
                .thenReturn(List.of(pending));

        Assert.expectThrows(RegistrationTeamFullException.class, () -> service.submit(7, request(), 1));
        Mockito.verify(reviews, Mockito.never()).save(Mockito.any());
    }

    private RegistrationRequestDTO request() {
        final RegistrationRequestDTO request = new RegistrationRequestDTO();
        request.setClubId(4);
        request.setIdCard("12-34");
        request.setName("Ada");
        request.setLastname("Example");
        request.setRoles(List.of(RoleType.COMPETITOR));
        request.setTeamPreference("Team A");
        return request;
    }
}
