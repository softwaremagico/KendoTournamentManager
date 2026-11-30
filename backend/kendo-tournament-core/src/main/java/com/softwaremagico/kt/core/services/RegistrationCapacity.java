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

import com.softwaremagico.kt.persistence.entities.RegistrationReview;
import com.softwaremagico.kt.persistence.values.RegistrationReviewStatus;
import com.softwaremagico.kt.persistence.values.RoleType;
import java.util.Collection;

/**
 * Calculates team capacity using confirmed members and pending reservations.
 * Callers must serialize the read and write of reservations in one transaction.
 */
public final class RegistrationCapacity {

    private RegistrationCapacity() {
    }

    public static int availableSlots(int teamSize, long confirmedMembers, long pendingReservations) {
        if (teamSize < 0 || confirmedMembers < 0 || pendingReservations < 0) {
            throw new IllegalArgumentException("Team capacity and occupancy must not be negative.");
        }
        final long remaining = (long) teamSize - confirmedMembers - pendingReservations;
        return remaining > 0 ? (int) remaining : 0;
    }

    /**
     * Counts pending competitor requests by exact team name, ignoring case and
     * surrounding whitespace. Processed requests no longer reserve a slot.
     */
    public static long pendingForTeam(Collection<RegistrationReview> reviews, String teamName) {
        if (teamName == null || teamName.isBlank()) {
            return 0;
        }
        final String normalizedName = teamName.trim();
        return reviews.stream()
                .filter(review -> review.getStatus() == RegistrationReviewStatus.PENDING)
                .filter(review -> review.getRequestedRole() == RoleType.COMPETITOR)
                .map(RegistrationReview::getTeamPreference)
                .filter(preference -> preference != null && preference.trim().equalsIgnoreCase(normalizedName))
                .count();
    }
}
