package com.softwaremagico.kt.core.controller;

/*-
 * #%L
 * Kendo Tournament Manager (Core)
 * %%
 * Copyright (C) 2021 - 2026 Softwaremagico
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

import com.softwaremagico.kt.core.controller.models.RegistrationClubDTO;
import com.softwaremagico.kt.core.controller.models.RegistrationConfigurationDTO;
import com.softwaremagico.kt.core.controller.models.RegistrationRequestDTO;
import com.softwaremagico.kt.core.controller.models.RegistrationResponseDTO;
import com.softwaremagico.kt.core.controller.models.RegistrationTeamDTO;
import com.softwaremagico.kt.core.exceptions.TournamentNotFoundException;
import com.softwaremagico.kt.core.exceptions.ValidateBadRequestException;
import com.softwaremagico.kt.core.providers.ClubProvider;
import com.softwaremagico.kt.core.providers.ParticipantProvider;
import com.softwaremagico.kt.core.providers.RoleProvider;
import com.softwaremagico.kt.core.providers.TournamentExtraPropertyProvider;
import com.softwaremagico.kt.core.providers.TournamentProvider;
import com.softwaremagico.kt.core.services.RegistrationTeamService;
import com.softwaremagico.kt.core.services.RegistrationCapacity;
import com.softwaremagico.kt.core.services.RegistrationReviewQueryService;
import com.softwaremagico.kt.persistence.entities.Club;
import com.softwaremagico.kt.persistence.entities.Participant;
import com.softwaremagico.kt.persistence.entities.Role;
import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.entities.Team;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.entities.TournamentExtraProperty;
import com.softwaremagico.kt.persistence.values.RoleType;
import com.softwaremagico.kt.persistence.values.TournamentExtraPropertyKey;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Controller;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Domain operations behind the credential-free registration form.
 * <p>
 * The invitation itself is validated by the REST layer, which also sets the
 * tenant before any repository is touched. This controller only accepts
 * tournament ids that came from a validated invitation.
 * </p>
 */
@Controller
public class RegistrationController {

    private static final List<RoleType> PUBLIC_ROLES = List.of(RoleType.COMPETITOR, RoleType.REFEREE);

    private final TournamentProvider tournamentProvider;

    private final ClubProvider clubProvider;

    private final ParticipantProvider participantProvider;

    private final RoleProvider roleProvider;

    private final RegistrationTeamService registrationTeamService;

    private final RegistrationReviewQueryService reviewQueries;

    private final TournamentExtraPropertyProvider tournamentExtraPropertyProvider;

    @Autowired
    public RegistrationController(TournamentProvider tournamentProvider, ClubProvider clubProvider,
                                  ParticipantProvider participantProvider, RoleProvider roleProvider,
                                  RegistrationTeamService registrationTeamService, RegistrationReviewQueryService reviewQueries,
                                  TournamentExtraPropertyProvider tournamentExtraPropertyProvider) {
        this.tournamentProvider = tournamentProvider;
        this.clubProvider = clubProvider;
        this.participantProvider = participantProvider;
        this.roleProvider = roleProvider;
        this.registrationTeamService = registrationTeamService;
        this.reviewQueries = reviewQueries;
        this.tournamentExtraPropertyProvider = tournamentExtraPropertyProvider;
    }

    @Transactional(readOnly = true)
    public Optional<Participant> findRegistrationParticipant(String idCard) {
        return participantProvider.findByIdCardForWrite(idCard);
    }

    @Transactional(readOnly = true)
    public RegistrationConfigurationDTO getConfiguration(Integer tournamentId) {
        final Tournament tournament = getOpenTournament(tournamentId);
        final RegistrationConfigurationDTO configuration = new RegistrationConfigurationDTO();
        configuration.setTournamentName(tournament.getName());
        configuration.setTeamSize(tournament.getTeamSize());
        configuration.setTeamSelectionEnabled(isTeamSelectionEnabled(tournament));
        configuration.setAvailableRoles(PUBLIC_ROLES);
        final List<RegistrationReview> pending = reviewQueries.pendingForTournament(tournament);
        final List<Team> allTeams = registrationTeamService.getAvailableTeams(tournament, null);
        final List<RegistrationTeamDTO> tournamentTeams = new ArrayList<>(allTeams.stream()
                .map(team -> toPublicTeam(team, tournament.getTeamSize(), pending)).toList());
        if (isTeamSelectionEnabled(tournament)) {
            tournamentTeams.addAll(proposedTeams(pending, pending, allTeams, tournament.getTeamSize()));
        }
        configuration.setTeams(tournamentTeams);
        configuration.setTakenTeamNames(java.util.stream.Stream.concat(
                allTeams.stream().map(Team::getName),
                pending.stream().map(RegistrationReview::getTeamPreference))
                .filter(Objects::nonNull).map(String::trim).filter(name -> !name.isEmpty())
                .distinct().toList());
        final List<RegistrationClubDTO> clubs = new ArrayList<>(clubProvider.getAll().stream()
                .map(club -> toPublicClub(club, tournament, pending, allTeams)).toList());
        for (RegistrationReview review : pending) {
            if (review.getClub() != null || isBlank(review.getNewClubName()) || isBlank(review.getNewClubCity())
                    || isBlank(review.getNewClubCountry())
                    || clubs.stream().anyMatch(club -> sameClub(club, review))) {
                continue;
            }
            final RegistrationClubDTO club = new RegistrationClubDTO();
            club.setId(-clubs.size() - 1);
            club.setPending(true);
            club.setName(review.getNewClubName());
            club.setCity(review.getNewClubCity());
            club.setCountry(review.getNewClubCountry());
            if (isTeamSelectionEnabled(tournament)) {
                club.setTeams(proposedTeams(pending.stream().filter(candidate -> sameClub(club, candidate)).toList(),
                        pending, allTeams, tournament.getTeamSize()));
            }
            clubs.add(club);
        }
        configuration.setClubs(clubs);
        return configuration;
    }

    @Transactional
    public RegistrationResponseDTO register(Integer tournamentId, RegistrationRequestDTO request, String createdBy) {
        return register(tournamentId, request, createdBy, true);
    }

    /** Applies an organizer-approved request without marking its role pending. */
    @Transactional
    public RegistrationResponseDTO registerApproved(Integer tournamentId, RegistrationRequestDTO request, String createdBy) {
        return register(tournamentId, request, createdBy, false);
    }

    private RegistrationResponseDTO register(Integer tournamentId, RegistrationRequestDTO request, String createdBy,
                                             boolean pendingReview) {
        final Tournament tournament = getOpenTournament(tournamentId);
        validate(request);
        final String normalizedIdCard = normalizeIdCard(request.getIdCard());

        // Reuse an existing record by normalized id card. Its personal data is
        // never overwritten by an anonymous registration, and no new club is
        // created just because the form offered one.
        final Optional<Participant> existing = participantProvider.findByIdCardForWrite(normalizedIdCard);
        final boolean isExisting = existing.isPresent();
        final Participant participant = existing.orElseGet(() -> {
            final Club club = resolveClub(request, createdBy);
            final Participant newParticipant = new Participant(normalizedIdCard, request.getName(), request.getLastname(), club);
            newParticipant.setCreatedBy(createdBy);
            return participantProvider.save(newParticipant);
        });

        final boolean competitorRequested = request.getRoles().contains(RoleType.COMPETITOR);
        final boolean competitorAlreadyRegistered = roleProvider.getAll(tournament, RoleType.COMPETITOR).stream()
                .anyMatch(role -> participant.equals(role.getParticipant()));
        final boolean tournamentStarted = tournament.getStartedAt() != null;
        // After the first fight, the competitive lineup is frozen: a later
        // referee-only request adds the new role but keeps the competitor role
        // and the team, so fights and results still refer to the same roster.
        final boolean keepCompetitorAfterStart = competitorAlreadyRegistered && !competitorRequested && tournamentStarted;
        final List<RoleType> effectiveRoles = new ArrayList<>(request.getRoles());
        if (keepCompetitorAfterStart) {
            effectiveRoles.add(RoleType.COMPETITOR);
        }
        // Previously submitted preferences remain valid when an organizer later changes the public form.
        final boolean teamSelectionEnabled = competitorRequested && (pendingReview
                ? isTeamSelectionEnabled(tournament)
                : tournament.getTeamSize() != null && tournament.getTeamSize() > 1);
        final String teamPreference = teamSelectionEnabled ? trimToNull(request.getTeamPreference()) : null;
        final List<Role> roles = roleProvider.createOrUpdateRoles(tournament, participant, effectiveRoles, teamPreference, pendingReview);
        final String teamName;
        if (teamSelectionEnabled && teamPreference != null) {
            teamName = registrationTeamService.assignParticipant(tournament, participant, teamPreference, createdBy);
        } else if (teamSelectionEnabled) {
            teamName = registrationTeamService.getTeamName(tournament, participant);
        } else if (!competitorRequested) {
            registrationTeamService.removeParticipant(tournament, participant);
            teamName = keepCompetitorAfterStart ? registrationTeamService.getTeamName(tournament, participant) : null;
        } else {
            teamName = registrationTeamService.getTeamName(tournament, participant);
        }
        return toResponse(participant, roles, teamName, isExisting);
    }

    private Tournament getOpenTournament(Integer tournamentId) {
        final Tournament tournament = tournamentProvider.get(tournamentId).orElseThrow(() ->
                new TournamentNotFoundException(getClass(), "No tournament found with id '" + tournamentId + "'."));
        if (tournament.isLocked()) {
            throw new ValidateBadRequestException(getClass(), "Registration is closed for this tournament.");
        }
        return tournament;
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
        if (request == null || isBlank(request.getName()) || isBlank(request.getLastname()) || isBlank(request.getIdCard())) {
            throw new ValidateBadRequestException(getClass(), "Participant data is missing.");
        }
        if (request.getRoles() == null || request.getRoles().size() != 1
                || request.getRoles().stream().anyMatch(role -> role == null || !PUBLIC_ROLES.contains(role))) {
            throw new ValidateBadRequestException(getClass(), "Exactly one public tournament role is required.");
        }
        if (request.getClubId() == null
                && (isBlank(request.getNewClubName()) || isBlank(request.getNewClubCity()) || isBlank(request.getNewClubCountry()))) {
            throw new ValidateBadRequestException(getClass(), "Select an existing club or enter the new club data.");
        }
    }

    private Club resolveClub(RegistrationRequestDTO request, String createdBy) {
        if (request.getClubId() != null) {
            return clubProvider.get(request.getClubId()).orElseThrow(() ->
                    new ValidateBadRequestException(getClass(), "The selected club does not exist."));
        }
        final Optional<Club> existing = clubProvider.findBy(request.getNewClubName().trim(), request.getNewClubCity().trim());
        if (existing.isPresent()) {
            return existing.orElseThrow();
        }
        final Club club = new Club(request.getNewClubName(), request.getNewClubCountry(), request.getNewClubCity());
        club.setCreatedBy(createdBy);
        return clubProvider.save(club);
    }

    private String normalizeIdCard(String idCard) {
        final Participant participant = new Participant();
        participant.setIdCard(idCard);
        return participant.getIdCard();
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private RegistrationClubDTO toPublicClub(Club club, Tournament tournament, List<RegistrationReview> pending,
                                             List<Team> allTeams) {
        final RegistrationClubDTO dto = new RegistrationClubDTO();
        dto.setId(club.getId());
        dto.setName(club.getName());
        dto.setCity(club.getCity());
        dto.setCountry(club.getCountry());
        final List<RegistrationTeamDTO> available = new ArrayList<>(registrationTeamService.filterAvailableTeams(allTeams, club.getId()).stream()
                .map(team -> toPublicTeam(team, tournament.getTeamSize(), pending))
                .toList());
        if (isTeamSelectionEnabled(tournament)) {
            pending.stream()
                    .filter(review -> review.getClub() != null && Objects.equals(review.getClub().getId(), club.getId())
                            || review.getClub() == null && sameClub(dto, review))
                    .map(RegistrationReview::getTeamPreference)
                    .filter(Objects::nonNull)
                    .map(String::trim)
                    .filter(name -> !name.isEmpty())
                    .filter(name -> allTeams.stream().noneMatch(team -> team.getName().equalsIgnoreCase(name)))
                    .filter(name -> available.stream().noneMatch(team -> team.getName().equalsIgnoreCase(name)))
                    .forEach(name -> {
                        final int slots = RegistrationCapacity.availableSlots(tournament.getTeamSize(), 0,
                                RegistrationCapacity.pendingForTeam(pending, name));
                        final RegistrationTeamDTO team = new RegistrationTeamDTO();
                        team.setName(name);
                        team.setFreeSlots(slots);
                        team.setPending(true);
                        available.add(team);
                    });
        }
        dto.setTeams(available);
        return dto;
    }

    private boolean sameClub(RegistrationClubDTO club, RegistrationReview review) {
        return review.getNewClubName() != null && review.getNewClubCity() != null
                && club.getName().trim().equalsIgnoreCase(review.getNewClubName().trim())
                && club.getCity() != null && club.getCity().trim().equalsIgnoreCase(review.getNewClubCity().trim());
    }

    private List<RegistrationTeamDTO> proposedTeams(List<RegistrationReview> clubRequests, List<RegistrationReview> pending,
                                                    List<Team> allTeams, Integer teamSize) {
        final List<RegistrationTeamDTO> result = new ArrayList<>();
        for (RegistrationReview review : clubRequests) {
            final String name = trimToNull(review.getTeamPreference());
            if (name == null || allTeams.stream().anyMatch(team -> team.getName().equalsIgnoreCase(name))
                    || result.stream().anyMatch(team -> team.getName().equalsIgnoreCase(name))) {
                continue;
            }
            final int slots = RegistrationCapacity.availableSlots(teamSize, 0, RegistrationCapacity.pendingForTeam(pending, name));
            final RegistrationTeamDTO team = new RegistrationTeamDTO();
            team.setName(name);
            team.setFreeSlots(slots);
            team.setPending(true);
            result.add(team);
        }
        return result;
    }

    private RegistrationTeamDTO toPublicTeam(Team team, Integer teamSize, List<RegistrationReview> pending) {
        final RegistrationTeamDTO dto = new RegistrationTeamDTO();
        dto.setName(team.getName());
        final int members = team.getMembers() == null ? 0 : (int) team.getMembers().stream().filter(Objects::nonNull).count();
        dto.setFreeSlots(RegistrationCapacity.availableSlots(teamSize == null ? 0 : teamSize, members,
                RegistrationCapacity.pendingForTeam(pending, team.getName())));
        return dto;
    }

    private RegistrationResponseDTO toResponse(Participant participant, List<Role> roles, String teamName, boolean existing) {
        final RegistrationResponseDTO response = new RegistrationResponseDTO();
        response.setId(participant.getId());
        response.setName(participant.getName());
        response.setLastname(participant.getLastname());
        response.setExistingParticipant(existing);
        response.setPendingReview(roles.stream().anyMatch(Role::isPendingReview));
        // Only acknowledge the public roles granted by this registration. An
        // existing participant may also hold organizer roles that must not be
        // echoed back to an anonymous caller.
        response.setRoles(roles.stream()
                .map(Role::getRoleType)
                .filter(PUBLIC_ROLES::contains)
                .distinct()
                .toList());
        response.setTeamName(teamName);
        return response;
    }
}
