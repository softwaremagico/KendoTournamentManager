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
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.repositories.RegistrationReviewRepository;
import com.softwaremagico.kt.persistence.repositories.TournamentRepository;
import com.softwaremagico.kt.persistence.repositories.TenantRepository;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Applies organizer decisions while retaining the original review record.
 */
@Service
public class RegistrationReviewDecisionService {
    private final RegistrationReviewRepository reviews;
    private final TournamentRepository tournaments;
    private final RegistrationController registrations;
    private final TeamProvider teams;
    private final TenantRepository tenants;

    public RegistrationReviewDecisionService(RegistrationReviewRepository reviews, TournamentRepository tournaments,
                                             RegistrationController registrations, TeamProvider teams, TenantRepository tenants) {
        this.reviews = reviews;
        this.tournaments = tournaments;
        this.registrations = registrations;
        this.teams = teams;
        this.tenants = tenants;
    }

    @Transactional
    public void decide(Integer reviewId, RegistrationReviewStatus decision, String actor) {
        final int tenantId = TenantContext.getRequiredTenantId();
        // Different tournaments in the same organization can approve the same
        // identity concurrently. Serialize approvals before locking a tournament.
        tenants.findForRegistrationUpdate(tenantId)
                .orElseThrow(() -> new ValidateBadRequestException(getClass(), "Organization not found."));
        // Lock the tournament first, matching the reservation submission order.
        final Integer tournamentId = reviews.findTournamentId(reviewId, tenantId)
                .orElseThrow(() -> new ValidateBadRequestException(getClass(), "Registration request not found."));
        final Tournament tournament = tournaments.findForRegistrationUpdate(tournamentId, tenantId)
                .orElseThrow(() -> new ValidateBadRequestException(getClass(), "Tournament not found."));
        final RegistrationReview review = reviews.findForUpdate(reviewId, tenantId)
                .orElseThrow(() -> new ValidateBadRequestException(getClass(), "Registration request not found."));
        if (review.getStatus() != RegistrationReviewStatus.PENDING) {
            throw new ValidateBadRequestException(getClass(), "Registration request has already been processed.");
        }
        if (decision == RegistrationReviewStatus.APPROVED) {
            if (tournament.isLocked()) {
                throw new ValidateBadRequestException(getClass(), "Registration is closed for this tournament.");
            }
            ensureTeamStillAvailable(review, tournament);
            final RegistrationRequestDTO request = toRequest(review);
            assignAvailableTeamWhenUnspecified(review, tournament, request, tenantId);
            registrations.registerApproved(tournament.getId(), request, actor);
        }
        review.process(decision, actor, LocalDateTime.now(ZoneId.systemDefault()));
        reviews.save(review);
    }

    private void assignAvailableTeamWhenUnspecified(RegistrationReview review, Tournament tournament,
                                                     RegistrationRequestDTO request, int tenantId) {
        if (review.getRequestedRole() != RoleType.COMPETITOR || review.getTeamPreference() != null
                || tournament.getTeamSize() == null || tournament.getTeamSize() <= 1) {
            return;
        }
        final List<Team> existing = teams.getAll(tournament);
        final List<RegistrationReview> pending = reviews.findByTenantIdAndTournamentAndStatus(
                tenantId, tournament, RegistrationReviewStatus.PENDING);
        final Team selected = existing.stream()
                .filter(team -> RegistrationCapacity.availableSlots(tournament.getTeamSize(), team.getMembers().size(),
                        RegistrationCapacity.pendingForTeam(pending, team.getName())) > 0)
                .max(Comparator.comparingInt((Team team) -> sameClubMembers(team, review))
                        .thenComparingInt(team -> team.getMembers().size()))
                .orElse(null);
        if (selected != null) {
            request.setTeamPreference(selected.getName());
            return;
        }
        int index = 1;
        while (true) {
            final String candidate = "Team " + index++;
            if (existing.stream().noneMatch(team -> candidate.equalsIgnoreCase(team.getName()))
                    && RegistrationCapacity.pendingForTeam(pending, candidate) == 0) {
                request.setTeamPreference(candidate);
                return;
            }
        }
    }

    private int sameClubMembers(Team team, RegistrationReview review) {
        if (review.getClub() == null) {
            return 0;
        }
        return (int) team.getMembers().stream().filter(member -> member != null && member.getClub() != null
                && Objects.equals(member.getClub().getId(), review.getClub().getId())).count();
    }

    private void ensureTeamStillAvailable(RegistrationReview review, Tournament tournament) {
        if (review.getTeamPreference() == null || tournament.getTeamSize() == null || tournament.getTeamSize() <= 1) {
            return;
        }
        final Team team = teams.getAll(tournament).stream()
                .filter(candidate -> candidate.getName().trim().equalsIgnoreCase(review.getTeamPreference().trim()))
                .findFirst().orElse(null);
        if (team != null && team.getMembers() != null && team.getMembers().size() >= tournament.getTeamSize()) {
            throw new RegistrationTeamFullException();
        }
    }

    private RegistrationRequestDTO toRequest(RegistrationReview review) {
        final RegistrationRequestDTO request = new RegistrationRequestDTO();
        request.setIdCard(review.getIdCard());
        request.setName(review.getParticipantName());
        request.setLastname(review.getParticipantLastname());
        request.setClubId(review.getClub() == null ? null : review.getClub().getId());
        request.setNewClubName(review.getNewClubName());
        request.setNewClubCity(review.getNewClubCity());
        request.setNewClubCountry(review.getNewClubCountry());
        request.setRoles(List.of(review.getRequestedRole()));
        request.setTeamPreference(review.getTeamPreference());
        return request;
    }
}
