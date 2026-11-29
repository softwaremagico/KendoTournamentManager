package com.softwaremagico.kt.core.providers;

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

import com.softwaremagico.kt.persistence.entities.Participant;
import com.softwaremagico.kt.persistence.entities.Role;
import com.softwaremagico.kt.persistence.entities.Tournament;
import com.softwaremagico.kt.persistence.repositories.RoleRepository;
import com.softwaremagico.kt.persistence.values.RoleType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RoleProvider extends CrudProvider<Role, Integer, RoleRepository> {

    private static final Set<RoleType> PUBLIC_ROLES = Set.of(RoleType.COMPETITOR, RoleType.REFEREE);

    @Autowired
    public RoleProvider(RoleRepository repository) {
        super(repository);
    }

    public List<Role> getAll(Tournament tournament) {
        final List<Role> roles = getRepository().findByTournament(tournament);
        roles.forEach(role -> role.setTournament(tournament));
        return roles;
    }

    public List<Role> getAll(Tournament tournament, RoleType roleType) {
        final List<Role> roles = getRepository().findByTournamentAndRoleType(tournament, roleType);
        roles.forEach(role -> role.setTournament(tournament));
        return roles;
    }

    public List<Role> getAll(RoleType roleType) {
        return getRepository().findByRoleType(roleType);
    }

    public List<Role> getAll(Tournament tournament, Collection<RoleType> roleTypes) {
        final List<Role> roles = getRepository().findByTournamentAndRoleTypeIn(tournament, roleTypes);
        roles.forEach(role -> role.setTournament(tournament));
        return roles;
    }

    public List<Role> getAllForDiplomas(Tournament tournament, Boolean onlyNewDiplomas, Collection<RoleType> roleTypes) {
        final List<Role> roles;
        if (onlyNewDiplomas != null && onlyNewDiplomas) {
            if (!roleTypes.isEmpty()) {
                roles = getRepository().findByTournamentAndDiplomaPrintedAndRoleTypeIn(tournament, false, roleTypes);
            } else {
                roles = getRepository().findByTournamentAndDiplomaPrinted(tournament, false);
            }
        } else {
            if (!roleTypes.isEmpty()) {
                roles = getRepository().findByTournamentAndRoleTypeIn(tournament, roleTypes);
            } else {
                roles = getRepository().findByTournament(tournament);
            }
        }
        roles.forEach(role -> role.setTournament(tournament));
        return roles;
    }

    public List<Role> getAllForAccreditations(Tournament tournament, Boolean onlyNewAccreditations, Collection<RoleType> roleTypes) {
        final List<Role> roles;
        if (onlyNewAccreditations != null && onlyNewAccreditations) {
            if (!roleTypes.isEmpty()) {
                roles = getRepository().findByTournamentAndAccreditationPrintedAndRoleTypeIn(tournament, false, roleTypes);
            } else {
                roles = getRepository().findByTournamentAndAccreditationPrinted(tournament, false);
            }
        } else {
            if (!roleTypes.isEmpty()) {
                roles = getRepository().findByTournamentAndRoleTypeIn(tournament, roleTypes);
            } else {
                roles = getRepository().findByTournament(tournament);
            }
        }
        roles.forEach(role -> role.setTournament(tournament));
        return roles;
    }

    public List<Role> get(Tournament tournament, List<Participant> participants) {
        return getRepository().findByTournamentAndParticipantIn(tournament, participants);
    }

    public List<Role> getBy(List<Participant> participants) {
        return getRepository().findByParticipantIn(participants);
    }

    public List<Role> get(List<Participant> participants, RoleType roleType) {
        return getRepository().findByParticipantInAndRoleType(participants, roleType);
    }

    public Role get(Tournament tournament, Participant participant) {
        return getRepository().findFirstByTournamentAndParticipant(tournament, participant);
    }

    public long count(Tournament tournament) {
        return getRepository().countByTournament(tournament);
    }

    public long count(Tournament tournament, RoleType roleType) {
        return getRepository().countByTournamentAndRoleType(tournament, roleType);
    }

    public long count(Participant participant, RoleType roleType) {
        return getRepository().countByParticipantAndRoleType(participant, roleType);
    }

    public void delete(Participant participant, Tournament tournament) {
        getRepository().deleteByParticipantAndTournament(participant, tournament);
    }

    /** Deletes only the requested role, preserving any other role of the participant. */
    public void delete(Participant participant, Tournament tournament, RoleType roleType) {
        getRepository().deleteByParticipantAndTournamentAndRoleType(participant, tournament, roleType);
    }

    public long delete(Tournament tournament) {
        return getRepository().deleteByTournament(tournament);
    }

    /**
     * Adds the requested public roles, replacing any public role that was not
     * requested. This lets a later self-registration change COMPETITOR to
     * REFEREE (or back) while preserving roles assigned by an organizer, such
     * as ORGANIZER or VOLUNTEER.
     */
    @Transactional
    public List<Role> createOrUpdateRoles(Tournament tournament, Participant participant, Collection<RoleType> roleTypes,
                                          String teamPreference, boolean pendingReview) {
        if (roleTypes == null || roleTypes.isEmpty()) {
            return List.of();
        }
        final Set<RoleType> requested = roleTypes.stream().filter(Objects::nonNull).collect(Collectors.toSet());
        final List<Role> currentRoles = getRepository().findAllByTournamentAndParticipant(tournament, participant);
        final Set<RoleType> obsolete = currentRoles.stream()
                .map(Role::getRoleType)
                .filter(roleType -> PUBLIC_ROLES.contains(roleType) && !requested.contains(roleType))
                .collect(Collectors.toSet());
        for (final RoleType roleType : obsolete) {
            getRepository().deleteByParticipantAndTournamentAndRoleType(participant, tournament, roleType);
        }
        for (final RoleType roleType : requested) {
            final Role role = currentRoles.stream()
                    .filter(current -> current.getRoleType() == roleType)
                    .findFirst()
                    .orElseGet(() -> new Role(tournament, participant, roleType));
            role.setTeamPreference(teamPreference);
            role.setPendingReview(pendingReview);
            save(role);
        }
        return getRepository().findAllByTournamentAndParticipant(tournament, participant).stream()
                .filter(role -> !obsolete.contains(role.getRoleType()))
                .toList();
    }
}
