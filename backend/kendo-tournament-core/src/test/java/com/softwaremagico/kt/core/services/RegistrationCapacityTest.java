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
import java.time.LocalDateTime;
import java.util.List;
import org.testng.Assert;
import org.testng.annotations.Test;

@Test(groups = "registrationTeamServiceTests")
public class RegistrationCapacityTest {

    @Test
    public void countsPendingReservationsAlongsideConfirmedMembers() {
        Assert.assertEquals(RegistrationCapacity.availableSlots(5, 2, 1), 2);
        Assert.assertEquals(RegistrationCapacity.availableSlots(5, 2, 3), 0);
        Assert.assertEquals(RegistrationCapacity.availableSlots(5, 5, 2), 0);
        Assert.assertEquals(RegistrationCapacity.availableSlots(5, 2, 0), 3);
    }

    @Test
    public void rejectsNegativeValues() {
        Assert.expectThrows(IllegalArgumentException.class, () -> RegistrationCapacity.availableSlots(-1, 0, 0));
        Assert.expectThrows(IllegalArgumentException.class, () -> RegistrationCapacity.availableSlots(3, -1, 0));
        Assert.expectThrows(IllegalArgumentException.class, () -> RegistrationCapacity.availableSlots(3, 0, -1));
    }

    @Test
    public void countsOnlyPendingCompetitorsForExactTeamName() {
        final RegistrationReview pending = request(" Team A ", RoleType.COMPETITOR);
        final RegistrationReview referee = request("Team A", RoleType.REFEREE);
        final RegistrationReview otherTeam = request("Team A 2", RoleType.COMPETITOR);
        final RegistrationReview approved = request("Team A", RoleType.COMPETITOR);
        approved.process(RegistrationReviewStatus.APPROVED, "editor", LocalDateTime.of(2026, 11, 30, 10, 30));
        final RegistrationReview rejected = request("team a", RoleType.COMPETITOR);
        rejected.process(RegistrationReviewStatus.REJECTED, "editor", LocalDateTime.of(2026, 11, 30, 10, 30));
        final List<RegistrationReview> requests = List.of(pending, referee, otherTeam, approved, rejected);

        Assert.assertEquals(RegistrationCapacity.pendingForTeam(requests, "team a"), 1L);
        Assert.assertEquals(RegistrationCapacity.pendingForTeam(requests, "Team A 2"), 1L);
        Assert.assertEquals(RegistrationCapacity.pendingForTeam(requests, ""), 0L);
        Assert.assertEquals(RegistrationCapacity.pendingForTeam(requests, null), 0L);
    }

    private RegistrationReview request(String team, RoleType role) {
        final RegistrationReview review = new RegistrationReview();
        review.setTeamPreference(team);
        review.setRequestedRole(role);
        return review;
    }
}
