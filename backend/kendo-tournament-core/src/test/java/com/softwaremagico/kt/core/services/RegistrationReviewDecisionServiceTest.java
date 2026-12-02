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

import com.softwaremagico.kt.core.controller.RegistrationController;
import com.softwaremagico.kt.core.controller.models.RegistrationRequestDTO;
import com.softwaremagico.kt.core.exceptions.ValidateBadRequestException;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamFullException;
import com.softwaremagico.kt.core.providers.TeamProvider;
import com.softwaremagico.kt.persistence.entities.Club;
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.Participant;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.repositories.RegistrationReviewRepository;
import com.softwaremagico.kt.persistence.repositories.TournamentRepository;
import com.softwaremagico.kt.persistence.repositories.TenantRepository;
import com.softwaremagico.kt.persistence.entities.Tenant;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import com.softwaremagico.kt.persistence.values.TournamentType;
import java.util.List;
import java.util.Optional;
import org.mockito.Mockito;
import org.mockito.ArgumentCaptor;
import org.testng.Assert;
import org.testng.annotations.AfterMethod;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

@Test(groups = "registrationTeamServiceTests")
public class RegistrationReviewDecisionServiceTest {
    private RegistrationReviewRepository reviews;
    private TournamentRepository tournaments;
    private RegistrationController registrations;
    private TeamProvider teams;
    private TenantRepository tenants;
    private RegistrationReviewDecisionService service;
    private RegistrationReview review;
    private Tournament tournament;

    @BeforeMethod
    public void setUp() {
        TenantContext.setTenantId(1);
        reviews = Mockito.mock(RegistrationReviewRepository.class);
        tournaments = Mockito.mock(TournamentRepository.class);
        registrations = Mockito.mock(RegistrationController.class);
        teams = Mockito.mock(TeamProvider.class);
        tenants = Mockito.mock(TenantRepository.class);
        Mockito.when(tenants.findForRegistrationUpdate(1)).thenReturn(Optional.of(Mockito.mock(Tenant.class)));
        service = new RegistrationReviewDecisionService(reviews, tournaments, registrations, teams, tenants);
        tournament = new Tournament("Cup", 1, 2, TournamentType.LEAGUE, "editor");
        tournament.setId(7);
        final Club club = new Club("Club", "Spain", "Madrid");
        club.setId(4);
        review = new RegistrationReview();
        review.setId(5);
        review.setTenantId(1);
        review.setTournament(tournament);
        review.setClub(club);
        review.setIdCard("1234");
        review.setParticipantName("Ada");
        review.setParticipantLastname("Example");
        review.setRequestedRole(RoleType.COMPETITOR);
        review.setTeamPreference("Team A");
        Mockito.when(reviews.findTournamentId(5, 1)).thenReturn(Optional.of(7));
        Mockito.when(reviews.findForUpdate(5, 1)).thenReturn(Optional.of(review));
        Mockito.when(tournaments.findForRegistrationUpdate(7, 1)).thenReturn(Optional.of(tournament));
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of());
    }

    @AfterMethod(alwaysRun = true)
    public void clearTenant() {
        TenantContext.clear();
    }

    @Test
    public void approvalAppliesRegistrationAndRetainsAuditRecord() {
        service.decide(5, RegistrationReviewStatus.APPROVED, "editor");
        Mockito.verify(registrations).registerApproved(Mockito.eq(7), Mockito.any(RegistrationRequestDTO.class), Mockito.eq("editor"));
        Mockito.verify(reviews).save(review);
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.APPROVED);
        Assert.assertEquals(review.getProcessedBy(), "editor");
        Assert.assertNotNull(review.getProcessedAt());
    }

    @Test
    public void rejectionDoesNotCreateRegistrationAndCannotBeRepeated() {
        service.decide(5, RegistrationReviewStatus.REJECTED, "editor");
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.REJECTED);
        Mockito.verifyNoInteractions(registrations);
        Assert.expectThrows(ValidateBadRequestException.class,
                () -> service.decide(5, RegistrationReviewStatus.APPROVED, "editor"));
    }

    @Test
    public void approvalLocksTheOrganizationBeforeTheTournament() {
        service.decide(5, RegistrationReviewStatus.REJECTED, "editor");
        final org.mockito.InOrder order = Mockito.inOrder(tenants, tournaments);
        order.verify(tenants).findForRegistrationUpdate(1);
        order.verify(tournaments).findForRegistrationUpdate(7, 1);
    }

    @Test
    public void rejectsDecisionsWhenTheOrganizationNoLongerExists() {
        Mockito.when(tenants.findForRegistrationUpdate(1)).thenReturn(Optional.empty());
        Assert.expectThrows(ValidateBadRequestException.class,
                () -> service.decide(5, RegistrationReviewStatus.REJECTED, "editor"));
        Mockito.verifyNoInteractions(tournaments, registrations);
    }

    @Test
    public void rejectsRequestOwnedByAnotherTenant() {
        Mockito.when(reviews.findTournamentId(5, 1)).thenReturn(Optional.empty());
        Assert.expectThrows(ValidateBadRequestException.class,
                () -> service.decide(5, RegistrationReviewStatus.APPROVED, "editor"));
        Mockito.verifyNoInteractions(registrations);
    }

    @Test
    public void automaticAssignmentDoesNotUseAReservedPlace() {
        review.setTeamPreference(null);
        final Team team = new Team("Team 1", tournament);
        team.addMember(new Participant());
        final RegistrationReview pending = new RegistrationReview();
        pending.setRequestedRole(RoleType.COMPETITOR);
        pending.setTeamPreference("Team 1");
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of(team));
        Mockito.when(reviews.findByTenantIdAndTournamentAndStatus(1, tournament, RegistrationReviewStatus.PENDING))
                .thenReturn(List.of(review, pending));

        service.decide(5, RegistrationReviewStatus.APPROVED, "editor");

        final ArgumentCaptor<RegistrationRequestDTO> request = ArgumentCaptor.forClass(RegistrationRequestDTO.class);
        Mockito.verify(registrations).registerApproved(Mockito.eq(7), request.capture(), Mockito.eq("editor"));
        Assert.assertEquals(request.getValue().getTeamPreference(), "Team 2");
    }

    @Test
    public void approvalFailsIfTournamentWasLocked() {
        tournament.setLocked(true);
        Assert.expectThrows(ValidateBadRequestException.class,
                () -> service.decide(5, RegistrationReviewStatus.APPROVED, "editor"));
        Mockito.verifyNoInteractions(registrations);
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.PENDING);
    }

    @Test
    public void approvalFailsIfRequestedTeamHasBecomeFull() {
        final Team team = new Team("Team A", tournament);
        team.addMember(new Participant());
        team.addMember(new Participant());
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of(team));
        Assert.expectThrows(RegistrationTeamFullException.class,
                () -> service.decide(5, RegistrationReviewStatus.APPROVED, "editor"));
        Mockito.verifyNoInteractions(registrations);
        Assert.assertEquals(review.getStatus(), RegistrationReviewStatus.PENDING);
    }

    @Test
    public void automaticAssignmentUsesTeamWithSpaceAfterReservations() {
        review.setTeamPreference(null);
        final Team team = new Team("Existing Team", tournament);
        Mockito.when(teams.getAll(tournament)).thenReturn(List.of(team));
        Mockito.when(reviews.findByTenantIdAndTournamentAndStatus(1, tournament, RegistrationReviewStatus.PENDING))
                .thenReturn(List.of(review));

        service.decide(5, RegistrationReviewStatus.APPROVED, "editor");

        final ArgumentCaptor<RegistrationRequestDTO> request = ArgumentCaptor.forClass(RegistrationRequestDTO.class);
        Mockito.verify(registrations).registerApproved(Mockito.eq(7), request.capture(), Mockito.eq("editor"));
        Assert.assertEquals(request.getValue().getTeamPreference(), "Existing Team");
    }

    @Test
    public void missingTournamentOrRequestCannotBeProcessed() {
        Mockito.when(tournaments.findForRegistrationUpdate(7, 1)).thenReturn(Optional.empty());
        Assert.expectThrows(ValidateBadRequestException.class,
                () -> service.decide(5, RegistrationReviewStatus.REJECTED, "editor"));
        Mockito.when(tournaments.findForRegistrationUpdate(7, 1)).thenReturn(Optional.of(tournament));
        Mockito.when(reviews.findForUpdate(5, 1)).thenReturn(Optional.empty());
        Assert.expectThrows(ValidateBadRequestException.class,
                () -> service.decide(5, RegistrationReviewStatus.REJECTED, "editor"));
        Mockito.verifyNoInteractions(registrations);
    }
}
