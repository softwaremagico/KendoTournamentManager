package com.softwaremagico.kt.core.controller.models;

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

import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import java.time.LocalDateTime;

/**
 * Organizer-only view of a registration request and its processing history.
 */
public record RegistrationReviewDTO(Integer id, Integer tournamentId, String tournamentName, String idCard,
                                    String participantName, String participantLastname, Integer clubId, String clubName,
                                    boolean proposedClub, String newClubCity, String newClubCountry, RoleType requestedRole,
                                    String teamPreference, boolean existingTeam, String contactEmail, String contactPhone,
                                    RegistrationReviewStatus status, LocalDateTime submittedAt, LocalDateTime processedAt,
                                    String processedBy) {
}
