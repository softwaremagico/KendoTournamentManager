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
import com.softwaremagico.kt.core.exceptions.ValidateBadRequestException;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamFullException;
import com.softwaremagico.kt.core.exceptions.RegistrationTeamNameExistsException;
import com.softwaremagico.kt.core.providers.ClubProvider;
import com.softwaremagico.kt.core.providers.TeamProvider;
import com.softwaremagico.kt.core.providers.TournamentExtraPropertyProvider;
import com.softwaremagico.kt.persistence.entities.Club;
import com.softwaremagico.kt.persistence.entities.Participant;
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.TenantContext;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.entities.TournamentExtraProperty;
import com.softwaremagico.kt.persistence.repositories.RegistrationReviewRepository;
import com.softwaremagico.kt.persistence.repositories.TournamentRepository;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import com.softwaremagico.kt.persistence.values.TournamentExtraPropertyKey;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Persists public requests without changing participants, clubs, roles or teams.
 */
@Service
public class RegistrationReviewSubmissionService {
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^\\+?[0-9\\s().-]{7,20}$");
    private final RegistrationReviewRepository reviews;
    private final TournamentRepository tournaments;
    private final ClubProvider clubs;
    private final TeamProvider teams;
    private final TournamentExtraPropertyProvider tournamentExtraPropertyProvider;

    public RegistrationReviewSubmissionService(RegistrationReviewRepository reviews, TournamentRepository tournaments,
                                               ClubProvider clubs, TeamProvider teams,
                                               TournamentExtraPropertyProvider tournamentExtraPropertyProvider) {
        this.reviews = reviews;
        this.tournaments = tournaments;
        this.clubs = clubs;
        this.teams = teams;
        this.tournamentExtraPropertyProvider = tournamentExtraPropertyProvider;
    }

    /**
     * The tournament row is locked until commit to serialize slot reservations
     * across all application instances.
     */
    @Transactional
    public RegistrationReview submit(Integer tournamentId, RegistrationRequestDTO request, int invitationVersion) {
        final int tenantId = TenantContext.getRequiredTenantId();
        final Tournament tournament = tournaments.findForRegistrationUpdate(tournamentId, tenantId)
                .orElseThrow(() -> new ValidateBadRequestException(getClass(), "Tournament not found."));
        if (tournament.getRegistrationVersion() != invitationVersion) {
            throw new ValidateBadRequestException(getClass(), "This registration invitation has been revoked.");
        }
        if (tournament.isLocked()) {
            throw new ValidateBadRequestException(getClass(), "Registration is closed for this tournament.");
        }
        validate(request);
        final Club club = request.getClubId() == null ? null : clubs.get(request.getClubId())
                .orElseThrow(() -> new ValidateBadRequestException(getClass(), "The selected club does not exist."));
        final RoleType role = request.getRoles().getFirst();
        final boolean teamSelectionEnabled = isTeamSelectionEnabled(tournament);
        final String preference = role == RoleType.COMPETITOR && teamSelectionEnabled
                ? trimToNull(request.getTeamPreference()) : null;
        final Team reservedTeam = reserveTeam(tournament, preference, tenantId, request.isNewTeam());
        final Participant normalized = new Participant();
        normalized.setIdCard(request.getIdCard());
        final RegistrationReview review = new RegistrationReview();
        review.setTournament(tournament);
        review.setClub(club);
        review.setIdCard(normalized.getIdCard());
        review.setParticipantName(request.getName().trim());
        review.setParticipantLastname(request.getLastname().trim());
        review.setNewClubName(trimToNull(request.getNewClubName()));
        review.setNewClubCity(trimToNull(request.getNewClubCity()));
        review.setNewClubCountry(trimToNull(request.getNewClubCountry()));
        review.setRequestedRole(role);
        review.setTeamPreference(preference);
        review.setContactEmail(trimToNull(request.getEmail()));
        review.setContactPhone(trimToNull(request.getPhone()));
        review.setReservedTeam(reservedTeam);
        review.setCreatedBy("public-registration");
        return reviews.save(review);
    }

    private Team reserveTeam(Tournament tournament, String preference, int tenantId, boolean newTeam) {
        if (preference == null) {
            return null;
        }
        final List<RegistrationReview> pending = reviews.findByTenantIdAndTournamentAndStatus(
                tenantId, tournament, RegistrationReviewStatus.PENDING);
        final Team team = teams.getAll(tournament).stream()
                .filter(candidate -> candidate.getName().trim().equalsIgnoreCase(preference))
                .findFirst().orElse(null);
        final long members = team == null || team.getMembers() == null ? 0 : team.getMembers().size();
        final long reservations = RegistrationCapacity.pendingForTeam(pending, preference);
        if (newTeam && (team != null || reservations > 0)) {
            throw new RegistrationTeamNameExistsException();
        }
        if (RegistrationCapacity.availableSlots(tournament.getTeamSize(), members, reservations) == 0) {
            throw new RegistrationTeamFullException();
        }
        return team;
    }

    private boolean isTeamSelectionEnabled(Tournament tournament) {
        if (tournament == null) {
            return false;
        }
        final Integer teamSize = tournament.getTeamSize();
        if (teamSize == null || teamSize <= 1) {
            return false;
        }
        final TournamentExtraProperty property = tournamentExtraPropertyProvider.getByTournamentAndProperty(tournament,
                TournamentExtraPropertyKey.ALLOW_PARTICIPANT_TEAM_SELECTION);
        return property == null || !"false".equalsIgnoreCase(property.getPropertyValue());
    }

    private void validate(RegistrationRequestDTO request) {
        if (request == null || trimToNull(request.getIdCard()) == null || trimToNull(request.getName()) == null
                || trimToNull(request.getLastname()) == null) {
            throw new ValidateBadRequestException(getClass(), "Participant data is missing.");
        }
        if (request.getRoles() == null || request.getRoles().size() != 1
                || (request.getRoles().getFirst() != RoleType.COMPETITOR && request.getRoles().getFirst() != RoleType.REFEREE)) {
            throw new ValidateBadRequestException(getClass(), "Exactly one public role is required.");
        }
        if (request.getClubId() == null && (trimToNull(request.getNewClubName()) == null
                || trimToNull(request.getNewClubCity()) == null || trimToNull(request.getNewClubCountry()) == null)) {
            throw new ValidateBadRequestException(getClass(), "Select an existing club or enter the new club data.");
        }
        validateOptionalContact(request.getEmail(), EMAIL_PATTERN, "Invalid contact email.");
        validateOptionalContact(request.getPhone(), PHONE_PATTERN, "Invalid contact phone.");
    }

    private void validateOptionalContact(String value, Pattern pattern, String message) {
        final String trimmed = trimToNull(value);
        if (trimmed != null && !pattern.matcher(trimmed).matches()) {
            throw new ValidateBadRequestException(getClass(), message);
        }
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
