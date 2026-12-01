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

import com.softwaremagico.kt.core.controller.models.RegistrationReviewDTO;
import com.softwaremagico.kt.core.providers.TeamProvider;
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.repositories.RegistrationReviewRepository;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import java.util.List;
import java.util.HashMap;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RegistrationReviewQueryService {
    private final RegistrationReviewRepository reviews;
    private final TeamProvider teams;

    public RegistrationReviewQueryService(RegistrationReviewRepository reviews, TeamProvider teams) {
        this.reviews = reviews;
        this.teams = teams;
    }

    @Transactional(readOnly = true)
    public List<RegistrationReviewDTO> list(RegistrationReviewStatus status) {
        final int tenantId = TenantContext.getRequiredTenantId();
        final Map<Integer, List<Team>> teamsByTournament = new HashMap<>();
        return (status == null ? reviews.findAllByTenantId(tenantId) : reviews.findByTenantIdAndStatus(tenantId, status))
                .stream().map(review -> toDto(review, teamsByTournament)).toList();
    }

    @Transactional(readOnly = true)
    public List<RegistrationReview> pendingForTournament(Tournament tournament) {
        return reviews.findByTenantIdAndTournamentAndStatus(TenantContext.getRequiredTenantId(),
                tournament, RegistrationReviewStatus.PENDING);
    }

    private RegistrationReviewDTO toDto(RegistrationReview review, Map<Integer, List<Team>> teamsByTournament) {
        return new RegistrationReviewDTO(review.getId(), review.getTournament().getId(), review.getTournament().getName(),
                review.getIdCard(), review.getParticipantName(), review.getParticipantLastname(),
                review.getClub() == null ? null : review.getClub().getId(),
                review.getClub() == null ? review.getNewClubName() : review.getClub().getName(),
                review.getClub() == null, review.getNewClubCity(), review.getNewClubCountry(), review.getRequestedRole(),
                review.getTeamPreference(), teamExists(review, teamsByTournament), review.getContactEmail(),
                review.getContactPhone(), review.getStatus(), review.getCreatedAt(),
                review.getProcessedAt(), review.getProcessedBy());
    }

    private boolean teamExists(RegistrationReview review, Map<Integer, List<Team>> teamsByTournament) {
        if (review.getTeamPreference() == null) {
            return false;
        }
        return teamsByTournament.computeIfAbsent(review.getTournament().getId(), ignored -> teams.getAll(review.getTournament())).stream()
                .anyMatch(team -> team.getName().trim().equalsIgnoreCase(review.getTeamPreference().trim()));
    }
}
